export interface Standoff2AvailableStats {
  playerLevel?: number;
  rankOrRating?: string;
  matchesPlayed?: number;
  wins?: number;
  winRatePct?: number;
  kdRatio?: number;
  kills?: number;
  deaths?: number;
  headshotPct?: number;
}

export type Standoff2SourceType = 'provider' | 'manual';
export type Standoff2VerificationStatus = 'verified' | 'unverified';

export interface Standoff2ProviderProfile {
  gameUid: string;
  nickname: string;
  avatarUrl: string | null;
  availableStats: Standoff2AvailableStats;
  providerId: string;
  providerName: string;
  sourceType: 'provider';
  verifiedStatus: 'verified';
  disclaimer: string | null;
  fetchedAt: string;
}

export type Standoff2LookupResult =
  | {
      ok: true;
      providerAvailable: boolean;
      profile: Standoff2ProviderProfile;
    }
  | {
      ok: false;
      providerAvailable: boolean;
      code: 'invalid_uid' | 'provider_unavailable' | 'player_not_found' | 'provider_error';
      message: string;
    };

export interface Standoff2ProviderStatus {
  providerConfigured: boolean;
  providerName: string | null;
  activeProviderId: string | null;
  activeMode: 'authorized_api' | 'manual_only';
  manualSubmissionAllowed: boolean;
}

export interface IStandoff2DataProvider {
  readonly id: string;
  readonly name: string;
  isConfigured(): boolean;
  fetchPlayerProfile(uid: string): Promise<Standoff2LookupResult>;
}
