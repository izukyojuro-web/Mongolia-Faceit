import { AuthorizedHttpStandoff2Provider } from './authorizedProvider';
import {
  IStandoff2DataProvider,
  Standoff2LookupResult,
  Standoff2ProviderStatus,
} from './types';
import { validateStandoff2Uid } from './validation';

export * from './types';
export { validateStandoff2Uid } from './validation';
export { AuthorizedHttpStandoff2Provider } from './authorizedProvider';

const authorizedProvider = new AuthorizedHttpStandoff2Provider();

export function getActiveStandoff2Provider(): IStandoff2DataProvider | null {
  return authorizedProvider.isConfigured() ? authorizedProvider : null;
}

export function getStandoff2ProviderStatus(): Standoff2ProviderStatus {
  const configured = authorizedProvider.isConfigured();
  return {
    providerConfigured: configured,
    providerName: configured ? authorizedProvider.name : null,
    activeProviderId: configured ? authorizedProvider.id : null,
    activeMode: configured ? 'authorized_api' : 'manual_only',
    manualSubmissionAllowed: true,
  };
}

export async function fetchStandoff2PlayerProfile(
  rawUid: string
): Promise<Standoff2LookupResult> {
  const uidCheck = validateStandoff2Uid(rawUid);
  if (uidCheck.ok === false) {
    return {
      ok: false,
      providerAvailable: authorizedProvider.isConfigured(),
      code: 'invalid_uid',
      message: uidCheck.error,
    };
  }

  if (authorizedProvider.isConfigured()) {
    return authorizedProvider.fetchPlayerProfile(uidCheck.value);
  }

  return {
    ok: false,
    providerAvailable: false,
    code: 'provider_unavailable',
    message:
      'Statistics provider unavailable. Submit your real Standoff 2 UID and nickname manually and verify via screenshot moderation.',
  };
}
