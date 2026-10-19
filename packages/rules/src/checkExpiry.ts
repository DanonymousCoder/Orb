import type { ExtractedField, CheckResult } from '@orb/shared';

export interface CheckExpiryOptions {
  /** Field name to search for in extracted fields. Defaults to 'expiry_date'. */
  fieldName?: string;
  /** Warning window in days before expiry. Defaults to 30. */
  warningWindowDays?: number;
  /** Reference date for deterministic comparison. Defaults to current date. */
  referenceDate?: Date;
  /** Custom check label. Defaults to 'Document Expiry Check'. */
  label?: string;
}

/**
 * Pure function: flags if a document is expired or expiring within N days.
 */
export function checkExpiry(
  fields: ExtractedField[],
  options: CheckExpiryOptions = {},
): CheckResult {
  const {
    fieldName = 'expiry_date',
    warningWindowDays = 30,
    referenceDate = new Date(),
    label = 'Document Expiry Check',
  } = options;

  const field = fields.find(
    (f) =>
      f.name.toLowerCase() === fieldName.toLowerCase() ||
      f.name.toLowerCase() === 'valid_until' ||
      f.name.toLowerCase() === 'expiration_date',
  );

  if (!field || !field.value.trim()) {
    return {
      id: 'check-expiry-missing',
      label,
      status: 'warning',
      reason: `Expiry date field "${fieldName}" could not be found or read from document`,
      source: 'rule',
    };
  }

  const expiryTimestamp = Date.parse(field.value.trim());
  if (Number.isNaN(expiryTimestamp)) {
    return {
      id: 'check-expiry-invalid',
      label,
      status: 'warning',
      reason: `Expiry date "${field.value}" is not a valid recognized date format`,
      source: 'rule',
    };
  }

  const expiryDate = new Date(expiryTimestamp);
  const diffMs = expiryDate.getTime() - referenceDate.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const formattedDate = expiryDate.toISOString().split('T')[0];

  if (diffDays < 0) {
    return {
      id: 'check-expiry-expired',
      label,
      status: 'fail',
      reason: `Document expired ${Math.abs(diffDays)} day(s) ago on ${formattedDate}`,
      source: 'rule',
    };
  }

  if (diffDays <= warningWindowDays) {
    return {
      id: 'check-expiry-warning',
      label,
      status: 'warning',
      reason: `Document expires soon on ${formattedDate} (in ${diffDays} days, within the ${warningWindowDays}-day threshold)`,
      source: 'rule',
    };
  }

  return {
    id: 'check-expiry-pass',
    label,
    status: 'pass',
    reason: `Document is valid until ${formattedDate} (${diffDays} days remaining)`,
    source: 'rule',
  };
}
