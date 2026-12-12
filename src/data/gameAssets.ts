import { MapInfo, NewsItem } from '../types/platform';

export const ASSETS = {
  heroArena: '/src/assets/images/hero_tactical_arena_1795641542956.jpg',
  mapSandstone: '/assets/aistudio/image_351d0473.png',
  mapProvince: '/assets/maps/province.jpg',
  mapRust: '/assets/maps/rust.png',
  mapZone9: '/assets/maps/zone9.jpg',
  mapBreeze: '/assets/maps/breeze.jpg',
  mapDune: '/assets/maps/dune.png',
  mapHanami: '/assets/maps/hanami.png',
  avatarOperator: '/src/assets/images/avatar_operator_one_1795641544372.jpg',
  avatarFalcon: '/src/assets/images/avatar_operator_two_1795641544790.jpg',
  charCompetitiveCt: '/src/assets/images/ct_competitive_operator_1796313322410.jpg',
  charAlliesCt: '/src/assets/images/ct_allies_operator_1796313323494.jpg',
  charDuelsT: '/src/assets/images/t_duels_operator_1796313323141.jpg',
  charTournamentT: '/src/assets/images/t_tournament_operator_1796313325807.jpg',
  brandLogo: '/src/assets/images/mongol_faceit_logo_1796314504617.jpg',
  shopArmoryHero: '/src/assets/images/shop_hero_showcase_1797072518970.jpg',
};

export const AVATAR_PRESETS: { id: string; label: string; url: string }[] = [
  { id: 'op-1', label: 'Carbon Operator', url: ASSETS.avatarOperator },
  { id: 'falcon', label: 'Steppe Falcon', url: ASSETS.avatarFalcon },
  { id: 'ub-ember', label: 'Ulaanbaatar Ember', url: 'svg:ember' },
  { id: 'altai-steel', label: 'Altai Steel', url: 'svg:steel' },
  { id: 'gobi-amber', label: 'Gobi Tactical', url: 'svg:amber' },
  { id: 'khan-obsidian', label: 'Khan Obsidian', url: 'svg:obsidian' },
];

export const STANDOFF_MAPS: MapInfo[] = [
  { name: 'Sandstone', imageUrl: ASSETS.mapSandstone, calloutFocus: 'Mid & Palace Control' },
  { name: 'Province', imageUrl: ASSETS.mapProvince, calloutFocus: 'Long A & Tunnel Splits' },
  { name: 'Rust', imageUrl: ASSETS.mapRust, calloutFocus: 'Catwalk & Container Crossfires' },
  { name: 'Zone 9', imageUrl: ASSETS.mapZone9, calloutFocus: 'Reactor & Storage Executes' },
  { name: 'Breeze', imageUrl: ASSETS.mapBreeze, calloutFocus: 'B Main & Courtyard Rotations' },
  { name: 'Dune', imageUrl: ASSETS.mapDune, calloutFocus: 'Temple & Mid Window Trades' },
  { name: 'Hanami', imageUrl: ASSETS.mapHanami, calloutFocus: 'Bridge & Shrine Retakes' },
];

export const PLATFORM_ANNOUNCEMENTS: NewsItem[] = [
  {
    id: 'news-1',
    category: 'Matchmaking',
    title: 'Allies 2v2, Competitive 5v5 & Tournament 5v5 Lobbies Live',
    summary:
      'Create custom rooms with real players, pick your mode and official Standoff 2 map, and launch once all players click Accept.',
    publishedAt: '2026-11-26',
  },
  {
    id: 'news-2',
    category: 'Competitive Integrity',
    title: 'Custom Room Verification & Standoff 2 ID Required',
    summary:
      'Standoff 2 does not expose an automated server creation API. Captains coordinate custom rooms via match code and submit verified scoreboards for ELO.',
    publishedAt: '2026-11-26',
  },
];
