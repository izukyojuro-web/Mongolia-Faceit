export type InventoryItemCategory =
  | 'badge'
  | 'frame'
  | 'trophy'
  | 'seasonal'
  | 'medal'
  | 'decoration';

export type InventoryRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface InventoryItemDefinition {
  id: string;
  category: InventoryItemCategory;
  nameEn: string;
  nameMn: string;
  descEn: string;
  descMn: string;
  imageKey: string;
  rarity: InventoryRarity;
  frameClass?: string;
}

export interface MissionDefinition {
  id: string;
  cadence: 'daily' | 'weekly';
  titleEn: string;
  titleMn: string;
  descEn: string;
  descMn: string;
  metric: 'verified_matches' | 'verified_wins' | 'verified_kills' | 'tournament_matches';
  targetValue: number;
  xpReward: number;
  fpReward: number;
  premiumOnly: boolean;
}

export interface AchievementDefinition {
  id: string;
  titleEn: string;
  titleMn: string;
  descEn: string;
  descMn: string;
  metric: 'verified_wins' | 'verified_matches' | 'verified_kills' | 'verified_player' | 'team_captain';
  targetValue: number;
  xpReward: number;
  rewardItemId: string;
}

export interface SubscriptionPlan {
  id: string;
  nameEn: string;
  nameMn: string;
  durationDays: number;
  priceMnt: number;
  badgeText: string;
  perksEn: string[];
  perksMn: string[];
}

export interface LevelProgressInfo {
  xp: number;
  level: number;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progressPct: number;
}

/**
 * Progressive account level curve:
 * Level 1: 0 XP | Level 2: 100 XP | Level 3: 250 XP | Level 4: 450 XP ...
 * xpFloor(L) = 25 * (L - 1) * (L + 2) -> smooth competitive scaling
 */
export function xpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  return 25 * (level - 1) * (level + 2);
}

export function computeLevelInfo(rawXp: number): LevelProgressInfo {
  const xp = Math.max(0, Math.floor(rawXp || 0));
  let level = 1;
  while (xp >= xpRequiredForLevel(level + 1) && level < 100) {
    level += 1;
  }
  const currentLevelFloorXp = xpRequiredForLevel(level);
  const nextLevelXp = xpRequiredForLevel(level + 1);
  const xpIntoLevel = xp - currentLevelFloorXp;
  const xpNeededForNext = Math.max(1, nextLevelXp - currentLevelFloorXp);
  const progressPct = Math.min(100, Math.round((xpIntoLevel / xpNeededForNext) * 100));
  return {
    xp,
    level,
    currentLevelFloorXp,
    nextLevelXp,
    xpIntoLevel,
    xpNeededForNext,
    progressPct,
  };
}

export const MISSIONS_CATALOG: MissionDefinition[] = [
  {
    id: 'daily_play_1',
    cadence: 'daily',
    titleEn: 'Daily Warmup · Play 1 Verified Match',
    titleMn: 'Өдрийн халаалт · 1 баталгаажсан тоглолт',
    descEn: 'Complete 1 moderator-verified competitive match today.',
    descMn: 'Өнөөдөр модератороор баталгаажсан 1 тоглолт дуусгана уу.',
    metric: 'verified_matches',
    targetValue: 1,
    xpReward: 50,
    fpReward: 30,
    premiumOnly: false,
  },
  {
    id: 'daily_win_1',
    cadence: 'daily',
    titleEn: 'Daily Victor · Win 1 Verified Match',
    titleMn: 'Өдрийн ялагч · 1 хожил авах',
    descEn: 'Secure a verified win in 2v2 or 5v5 competitive play today.',
    descMn: 'Өнөөдөр 2v2 эсвэл 5v5 горимд 1 баталгаажсан хожил байгуулна уу.',
    metric: 'verified_wins',
    targetValue: 1,
    xpReward: 50,
    fpReward: 50,
    premiumOnly: false,
  },
  {
    id: 'daily_prem_frags',
    cadence: 'daily',
    titleEn: 'Premium Contract · 15 Verified Eliminations',
    titleMn: 'Premium Даалгавар · 15 устгалт',
    descEn: 'Premium mission: Record 15 verified eliminations today.',
    descMn: 'Premium гишүүний өдрийн тусгай даалгавар: 15 килл хийх.',
    metric: 'verified_kills',
    targetValue: 15,
    xpReward: 80,
    fpReward: 75,
    premiumOnly: true,
  },
  {
    id: 'weekly_wins_3',
    cadence: 'weekly',
    titleEn: 'Weekly Grinder · Win 3 Verified Matches',
    titleMn: '7 хоногийн зорилт · 3 хожил авах',
    descEn: 'Achieve 3 verified competitive victories this week.',
    descMn: 'Энэ 7 хоногт 3 удаа баталгаажсан хожил авна уу.',
    metric: 'verified_wins',
    targetValue: 3,
    xpReward: 150,
    fpReward: 120,
    premiumOnly: false,
  },
  {
    id: 'weekly_kills_50',
    cadence: 'weekly',
    titleEn: 'Sharpshooter · 50 Verified Eliminations',
    titleMn: 'Мэргэн буудагч · 50 устгалт',
    descEn: 'Log 50 verified eliminations across matches this week.',
    descMn: 'Энэ 7 хоногийн баталгаажсан тоглолтуудад нийт 50 килл хийнэ үү.',
    metric: 'verified_kills',
    targetValue: 50,
    xpReward: 175,
    fpReward: 150,
    premiumOnly: false,
  },
  {
    id: 'weekly_prem_tourney',
    cadence: 'weekly',
    titleEn: 'Premium Cup · Play 1 Tournament Match',
    titleMn: 'Premium Тэмцээн · 1 цомын тоглолт',
    descEn: 'Premium mission: Compete in a verified tournament bracket match.',
    descMn: 'Premium даалгавар: Тэмцээний баталгаажсан тоглолтод оролцох.',
    metric: 'tournament_matches',
    targetValue: 1,
    xpReward: 200,
    fpReward: 200,
    premiumOnly: true,
  },
];

export const INVENTORY_CATALOG: InventoryItemDefinition[] = [
  {
    id: 'badge_founder_mn',
    category: 'badge',
    nameEn: 'Mongol Vanguard Badge',
    nameMn: 'Монгол Авангард Тэмдэг',
    descEn: 'Official competitive community badge on MONGOL FACEIT.',
    descMn: 'MONGOL FACEIT өрсөлдөөнт нийгэмлэгийн албан ёсны тэмдэг.',
    imageKey: 'shield-ember',
    rarity: 'common',
  },
  {
    id: 'badge_verified_op',
    category: 'badge',
    nameEn: 'Verified Standoff 2 Operator',
    nameMn: 'Баталгаажсан Тоглогч Тэмдэг',
    descEn: 'Awarded when moderators verify your real Standoff 2 player account.',
    descMn: 'Модератор таны Standoff 2 бүртгэлийг шалгаж баталгаажуулсны дараа олгогдоно.',
    imageKey: 'badge-check',
    rarity: 'rare',
  },
  {
    id: 'badge_premium_crown',
    category: 'badge',
    nameEn: 'Mongol Faceit Premium Crest',
    nameMn: 'Premium Гишүүний Тэмдэг',
    descEn: 'Exclusive profile emblem for authorized MONGOL FACEIT Premium members.',
    descMn: 'Баталгаажсан MONGOL FACEIT Premium гишүүдийн онцгой тэмдэг.',
    imageKey: 'crown-gold',
    rarity: 'legendary',
  },
  {
    id: 'frame_ember',
    category: 'frame',
    nameEn: 'Ember Strike Frame',
    nameMn: 'Галт Цохилт Хүрээ',
    descEn: 'Signature MONGOL FACEIT orange avatar perimeter frame.',
    descMn: 'MONGOL FACEIT улбар шар өнгийн аватар хүрээ.',
    imageKey: 'frame-ember',
    rarity: 'rare',
    frameClass: 'frame-ember',
  },
  {
    id: 'frame_challenger',
    category: 'frame',
    nameEn: 'Challenger Frost Frame',
    nameMn: 'Чалленжер Мөсөн Хүрээ',
    descEn: 'High-tier competitive cyan-blue avatar frame.',
    descMn: 'Дээд зэрэглэлийн цэнхэр аватар хүрээ.',
    imageKey: 'frame-challenger',
    rarity: 'epic',
    frameClass: 'frame-challenger',
  },
  {
    id: 'frame_gold_premium',
    category: 'frame',
    nameEn: 'Golden Khan Frame',
    nameMn: 'Алтан Хаан Хүрээ',
    descEn: 'Exclusive golden frame for Premium members & tournament champions.',
    descMn: 'Premium гишүүд болон тэмцээний аваргуудад зориулсан алтан хүрээ.',
    imageKey: 'frame-gold',
    rarity: 'legendary',
    frameClass: 'frame-gold',
  },
  {
    id: 'trophy_first_win',
    category: 'trophy',
    nameEn: 'First Blood Victory Trophy',
    nameMn: 'Анхны Хожлын Цом',
    descEn: 'Unlocked after your first moderator-verified competitive win.',
    descMn: 'Анхны баталгаажсан хожлын дараа нээгдэнэ.',
    imageKey: 'trophy-ember',
    rarity: 'common',
  },
  {
    id: 'trophy_100_frags',
    category: 'trophy',
    nameEn: 'Centurion Eliminator Trophy',
    nameMn: '100 Устгалтын Цом',
    descEn: 'Unlocked upon reaching 100 verified eliminations.',
    descMn: 'Нийт 100 баталгаажсан килл хийхэд нээгдэнэ.',
    imageKey: 'crosshair-gold',
    rarity: 'epic',
  },
  {
    id: 'medal_tourney_mvp',
    category: 'medal',
    nameEn: 'Tournament MVP Medal',
    nameMn: 'Тэмцээний MVP Медаль',
    descEn: 'Awarded to tournament Most Valuable Players by platform admins.',
    descMn: 'Тэмцээний шилдэг тоглогч (MVP)-д админаас олгох медаль.',
    imageKey: 'medal-mvp',
    rarity: 'legendary',
  },
  {
    id: 'medal_tourney_champ',
    category: 'medal',
    nameEn: 'Mongol Cup Champion Medal',
    nameMn: 'Монгол Цомын Аваргын Медаль',
    descEn: 'Awarded to championship roster members.',
    descMn: 'Тэмцээнд түрүүлсэн багийн гишүүдэд олгох медаль.',
    imageKey: 'trophy-gold',
    rarity: 'legendary',
  },
  {
    id: 'seasonal_s1_contender',
    category: 'seasonal',
    nameEn: 'Season 1 Contender Emblem',
    nameMn: '1-р Улирлын Оролцогч',
    descEn: 'Commemorative seasonal award distributed at season conclusion.',
    descMn: 'Улирлын төгсгөлд олгох дурсгалын шагнал.',
    imageKey: 'season-shield',
    rarity: 'rare',
  },
  {
    id: 'deco_steppe_banner',
    category: 'decoration',
    nameEn: 'Steppe Arena Profile Banner',
    nameMn: 'Тал Нутгийн Арена Чимэглэл',
    descEn: 'Tactical obsidian & orange header accent on your player card.',
    descMn: 'Таны профайл карт дээрх хар-улбар шар гоёлын чимэглэл.',
    imageKey: 'banner-steppe',
    rarity: 'rare',
  },
];

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: 'ach_first_win',
    titleEn: 'First Verified Victory',
    titleMn: 'Анхны Баталгаажсан Хожил',
    descEn: 'Win 1 verified match on MONGOL FACEIT.',
    descMn: 'MONGOL FACEIT дээр 1 баталгаажсан хожил авах.',
    metric: 'verified_wins',
    targetValue: 1,
    xpReward: 75,
    rewardItemId: 'trophy_first_win',
  },
  {
    id: 'ach_veteran_10',
    titleEn: 'Arena Veteran (10 Matches)',
    titleMn: 'Талбайн Туршлага (10 Тоглолт)',
    descEn: 'Complete 10 verified competitive matches.',
    descMn: 'Нийт 10 баталгаажсан тоглолт дуусгах.',
    metric: 'verified_matches',
    targetValue: 10,
    xpReward: 150,
    rewardItemId: 'frame_ember',
  },
  {
    id: 'ach_slayer_100',
    titleEn: '100 Verified Eliminations',
    titleMn: '100 Устгалт',
    descEn: 'Reach 100 cumulative verified kills.',
    descMn: 'Нийт 100 баталгаажсан килл хийх.',
    metric: 'verified_kills',
    targetValue: 100,
    xpReward: 200,
    rewardItemId: 'trophy_100_frags',
  },
  {
    id: 'ach_verified_id',
    titleEn: 'Verified Standoff 2 Identity',
    titleMn: 'Баталгаажсан Бүртгэл',
    descEn: 'Pass manual admin review for your Standoff 2 account.',
    descMn: 'Standoff 2 бүртгэлээ админаар баталгаажуулах.',
    metric: 'verified_player',
    targetValue: 1,
    xpReward: 100,
    rewardItemId: 'badge_verified_op',
  },
];

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'premium_monthly',
    nameEn: 'MONGOL FACEIT Premium · 30 Days',
    nameMn: 'MONGOL FACEIT Premium · 30 Хоног',
    durationDays: 30,
    priceMnt: 15000,
    badgeText: 'PREMIUM 30D',
    perksEn: [
      'Exclusive Premium Crest badge & Golden Khan avatar frame',
      'Access to Premium Daily & Weekly XP/FP missions',
      'Advanced per-map & K/D analytics breakdown on Profile',
      'Priority season reward bonus & custom profile decoration',
    ],
    perksMn: [
      'Онцгой Premium тэмдэг болон Алтан Хаан аватар хүрээ',
      'Premium гишүүдийн өдөр болон 7 хоногийн нэмэлт XP/FP даалгаврууд',
      'Профайл дээрх дэлгэрэнгүй мап болон K/D статистик',
      'Улирлын төгсгөлийн нэмэлт шагнал ба профайл чимэглэл',
    ],
  },
  {
    id: 'premium_quarterly',
    nameEn: 'MONGOL FACEIT Premium · 90 Days',
    nameMn: 'MONGOL FACEIT Premium · 90 Хоног',
    durationDays: 90,
    priceMnt: 39000,
    badgeText: 'BEST VALUE',
    perksEn: [
      'Full 90-day Premium membership coverage (save 13%)',
      'All Premium missions, badges, frames, and deep analytics',
      'Custom profile decoration & priority tournament profile highlight',
    ],
    perksMn: [
      '90 хоногийн бүрэн Premium гишүүнчлэл (13% хэмнэлт)',
      'Бүх Premium даалгавар, хүрээ, тэмдэг ба дэлгэрэнгүй статистик',
      'Профайл чимэглэл ба тэмцээний онцгой тэмдэглэгээ',
    ],
  },
];
