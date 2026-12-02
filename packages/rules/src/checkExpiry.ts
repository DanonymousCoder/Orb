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

/** Midnight UTC for a real calendar date written YYYY-MM-DD (a time may follow). */
function parseIsoDate(value: string): number | undefined {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T[\d:.+Z-]*)?$/);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC rolls 30 February over into March, which would hide a misread
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.getTime()
    : undefined;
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

  // Anything looser (such as text that merely contains a year) must be checked by a person
  const expiryTimestamp = parseIsoDate(field.value.trim());
  if (expiryTimestamp === undefined) {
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
