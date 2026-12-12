import {
  IStandoff2DataProvider,
  Standoff2AvailableStats,
  Standoff2LookupResult,
} from './types';
import {
  cleanEnv,
  finiteNumberOrUndefined,
  nonEmptyStringOrUndefined,
  safeHttpsAvatarOrNull,
} from './validation';

/**
 * Authorized external Standoff 2 API provider adapter.
 * Reads optional server-side environment variables:
 * - STANDOFF2_PROVIDER_API_URL
 * - STANDOFF2_PROVIDER_API_KEY
 * - STANDOFF2_PROVIDER_NAME
 *
 * Never invents endpoints or missing statistics. Only returns fields
 * actually supplied by the configured authorized API.
 */
export class AuthorizedHttpStandoff2Provider implements IStandoff2DataProvider {
  readonly id = 'authorized-http';

  get name(): string {
    return (
      cleanEnv(process.env.STANDOFF2_PROVIDER_NAME) || 'Authorized Standoff 2 Data Provider'
    );
  }

  private getConfig(): {
    apiUrl: string;
    apiKey: string;
    providerName: string;
    configured: boolean;
  } {
    const rawUrl = cleanEnv(process.env.STANDOFF2_PROVIDER_API_URL);
    const apiKey = cleanEnv(process.env.STANDOFF2_PROVIDER_API_KEY);
    const providerName = this.name;

    let validUrl = '';
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:') {
          validUrl = parsed.toString().replace(/\/+$/, '');
        }
      } catch {
        validUrl = '';
      }
    }

    return {
      apiUrl: validUrl,
      apiKey,
      providerName,
      configured: Boolean(validUrl && apiKey),
    };
  }

  isConfigured(): boolean {
    return this.getConfig().configured;
  }

  async fetchPlayerProfile(uid: string): Promise<Standoff2LookupResult> {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      return {
        ok: false,
        providerAvailable: false,
        code: 'provider_unavailable',
        message:
          'Statistics provider unavailable. No authorized Standoff 2 API provider is configured on the server.',
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const endpoint = cfg.apiUrl.includes('{uid}')
        ? cfg.apiUrl.replace('{uid}', encodeURIComponent(uid))
        : `${cfg.apiUrl}/players/${encodeURIComponent(uid)}`;

      const res = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
          'X-API-Key': cfg.apiKey,
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.status === 404) {
        return {
          ok: false,
          providerAvailable: true,
          code: 'player_not_found',
          message: `No Standoff 2 profile was returned for UID ${uid}.`,
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          providerAvailable: true,
          code: 'provider_error',
          message: `Authorized Standoff 2 data provider returned HTTP ${res.status}.`,
        };
      }

      const raw = (await res.json()) as Record<string, unknown>;
      const payload =
        raw && typeof raw.data === 'object' && raw.data !== null
          ? (raw.data as Record<string, unknown>)
          : raw;

      const nickname =
        nonEmptyStringOrUndefined(payload.nickname) ||
        nonEmptyStringOrUndefined(payload.username) ||
        nonEmptyStringOrUndefined(payload.name);

      if (!nickname) {
        return {
          ok: false,
          providerAvailable: true,
          code: 'provider_error',
          message: 'Authorized provider response did not include a player nickname.',
        };
      }

      const statsObj =
        payload.stats && typeof payload.stats === 'object' && payload.stats !== null
          ? (payload.stats as Record<string, unknown>)
          : payload;

      const availableStats: Standoff2AvailableStats = {};
      const playerLevel =
        finiteNumberOrUndefined(payload.level) ??
        finiteNumberOrUndefined(payload.playerLevel) ??
        finiteNumberOrUndefined(statsObj.level);
      if (playerLevel !== undefined) availableStats.playerLevel = playerLevel;

      const rankOrRating =
        nonEmptyStringOrUndefined(payload.rank) ??
        nonEmptyStringOrUndefined(payload.rating) ??
        nonEmptyStringOrUndefined(payload.rankName) ??
        nonEmptyStringOrUndefined(statsObj.rank);
      if (rankOrRating !== undefined) availableStats.rankOrRating = rankOrRating;

      const matchesPlayed =
        finiteNumberOrUndefined(statsObj.matchesPlayed) ??
        finiteNumberOrUndefined(statsObj.matches);
      if (matchesPlayed !== undefined) availableStats.matchesPlayed = matchesPlayed;

      const wins = finiteNumberOrUndefined(statsObj.wins);
      if (wins !== undefined) availableStats.wins = wins;

      const winRatePct =
        finiteNumberOrUndefined(statsObj.winRatePct) ??
        finiteNumberOrUndefined(statsObj.winRate);
      if (winRatePct !== undefined) availableStats.winRatePct = winRatePct;

      const kdRatio =
        finiteNumberOrUndefined(statsObj.kdRatio) ??
        finiteNumberOrUndefined(statsObj.kd);
      if (kdRatio !== undefined) availableStats.kdRatio = kdRatio;

      const kills = finiteNumberOrUndefined(statsObj.kills);
      if (kills !== undefined) availableStats.kills = kills;

      const deaths = finiteNumberOrUndefined(statsObj.deaths);
      if (deaths !== undefined) availableStats.deaths = deaths;

      const headshotPct =
        finiteNumberOrUndefined(statsObj.headshotPct) ??
        finiteNumberOrUndefined(statsObj.headshotRate);
      if (headshotPct !== undefined) availableStats.headshotPct = headshotPct;

      return {
        ok: true,
        providerAvailable: true,
        profile: {
          gameUid: uid,
          nickname: nickname.slice(0, 32),
          avatarUrl:
            safeHttpsAvatarOrNull(payload.avatarUrl) ??
            safeHttpsAvatarOrNull(payload.avatar_url) ??
            safeHttpsAvatarOrNull(payload.avatar),
          availableStats,
          providerId: this.id,
          providerName: cfg.providerName,
          sourceType: 'provider',
          verifiedStatus: 'verified',
          disclaimer: null,
          fetchedAt: new Date().toISOString(),
        },
      };
    } catch {
      return {
        ok: false,
        providerAvailable: true,
        code: 'provider_error',
        message: 'Failed to reach authorized Standoff 2 data provider.',
      };
    }
  }
}
