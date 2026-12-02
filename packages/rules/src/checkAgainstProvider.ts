import type { ExtractedField, CheckResult } from '@orb/shared';

export interface ProviderVerificationData {
  licenceNumber?: string;
  fullName?: string;
  dateOfBirth?: string;
  plateNumber?: string;
  status?: 'active' | 'expired' | 'suspended' | 'not_found';
  [key: string]: string | undefined;
}

export interface CheckAgainstProviderOptions {
  label?: string;
  /** Primary field name in extractedFields to compare (e.g. 'licence_number' or 'plate_number') */
  primaryFieldName?: string;
  /** Primary field key in providerData to compare against (e.g. 'licenceNumber' or 'plateNumber') */
  providerKey?: string;
}

/**
 * Pure function: compares extracted fields with a KYC provider response payload.
 */
export function checkAgainstProvider(
  extractedFields: ExtractedField[],
  providerData: ProviderVerificationData,
  options: CheckAgainstProviderOptions = {},
): CheckResult {
  const {
    label = 'KYC Provider Verification Check',
    primaryFieldName = 'licence_number',
    providerKey = 'licenceNumber',
  } = options;

  if (providerData.status === 'not_found') {
    return {
      id: 'check-provider-not-found',
      label,
      status: 'fail',
      reason: 'Record was not found in official registry database',
      source: 'provider',
    };
  }

  if (providerData.status === 'suspended') {
    return {
      id: 'check-provider-suspended',
      label,
      status: 'fail',
      reason: 'Registry record status is currently suspended or revoked',
      source: 'provider',
    };
  }

  if (providerData.status === 'expired') {
    return {
      id: 'check-provider-expired',
      label,
      status: 'fail',
      reason: 'Registry record status is expired',
      source: 'provider',
    };
  }

  const extractedField = extractedFields.find(
    (f) =>
      f.name.toLowerCase() === primaryFieldName.toLowerCase() ||
      f.name.toLowerCase().replace(/_/g, '') === primaryFieldName.toLowerCase().replace(/_/g, ''),
  );

  const providerValue = providerData[providerKey];

  if (!extractedField?.value?.trim() || !providerValue?.trim()) {
    return {
      id: 'check-provider-missing-data',
      label,
      status: 'warning',
      reason: `Cannot verify against provider: missing field data (${!extractedField ? 'extracted document field missing' : 'provider response field missing'})`,
      source: 'provider',
    };
  }

  const normExtracted = extractedField.value
    .trim()
    .toUpperCase()
    .replace(/[\s\-_]/g, '');
  const normProvider = providerValue
    .trim()
    .toUpperCase()
    .replace(/[\s\-_]/g, '');

  if (normExtracted !== normProvider) {
    return {
      id: 'check-provider-mismatch',
      label,
      status: 'fail',
      reason: `Extracted ${primaryFieldName} "${extractedField.value}" does not match official registry record "${providerValue}"`,
      source: 'provider',
    };
  }

  // Also check full name if provided in both
  if (providerData.fullName) {
    const extractedNameField = extractedFields.find(
      (f) => f.name.toLowerCase() === 'full_name' || f.name.toLowerCase() === 'name',
    );
    if (extractedNameField?.value) {
      const extTokens = extractedNameField.value
        .toLowerCase()
        .replace(/[^\p{L}\s]/gu, '')
        .split(/\s+/)
        .sort()
        .join(' ');
      const provTokens = providerData.fullName
        .toLowerCase()
        .replace(/[^\p{L}\s]/gu, '')
        .split(/\s+/)
        .sort()
        .join(' ');

      if (extTokens !== provTokens) {
        return {
          id: 'check-provider-name-warning',
          label,
          status: 'warning',
          reason: `Document ID matches registry, but name has variation: "${extractedNameField.value}" vs registry name "${providerData.fullName}"`,
          source: 'provider',
        };
      }
    }
  }

  return {
    id: 'check-provider-verified-pass',
    label,
    status: 'pass',
    reason: `Successfully confirmed and matched against government database registry`,
    source: 'provider',
  };
}
