/**
 * License key validation via LemonSqueezy.
 *
 * Phase 1: interface + stub only.
 * TODO (Phase 2): Implement real LemonSqueezy license-key activation and
 * validation calls. See https://docs.lemonsqueezy.com/api/license-keys
 *
 * The flow will be:
 *   1. User enters license key in Options page
 *   2. POST to https://api.lemonsqueezy.com/v1/licenses/activate with
 *      { license_key, instance_name: chrome.runtime.id }
 *   3. On success, store { licenseKey, licenseStatus: 'pro', licenseEmail }
 *   4. Background service worker validates on each startup via
 *      POST /v1/licenses/validate
 */

export type LicenseStatus = 'free' | 'pro' | 'invalid';

export interface LicenseValidationResult {
  status: LicenseStatus;
  email: string | null;
  error: string | null;
}

/**
 * Activates a license key against LemonSqueezy.
 * Returns the validated status and associated email.
 */
// eslint-disable-next-line @typescript-eslint/require-await
export async function activateLicense(
  _licenseKey: string,
): Promise<LicenseValidationResult> {
  // TODO (Phase 2): Implement real LemonSqueezy activation
  // POST https://api.lemonsqueezy.com/v1/licenses/activate
  return { status: 'free', email: null, error: 'License activation not yet implemented.' };
}

/**
 * Validates a previously-activated license key.
 * Called on extension startup to verify the stored key is still valid.
 */
// eslint-disable-next-line @typescript-eslint/require-await
export async function validateLicense(
  _licenseKey: string,
): Promise<LicenseValidationResult> {
  // TODO (Phase 2): Implement real LemonSqueezy validation
  // POST https://api.lemonsqueezy.com/v1/licenses/validate
  return { status: 'free', email: null, error: null };
}

/**
 * Returns whether the current stored license grants Pro features.
 */
export function isPro(status: LicenseStatus | null): boolean {
  return status === 'pro';
}
