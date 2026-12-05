import type { CheckResult } from '@orb/shared';

/**
 * Wording for the message sent to a driver (and to the drafting model). Check reasons
 * are written for reviewers and can quote names, plates, licence numbers or another
 * application, so none of that text is passed on.
 */
const DRIVER_REASONS: Array<[prefix: string, reason: string]> = [
  ['check-expiry-expired', 'The document has expired. Please send a current one.'],
  ['check-expiry-warning', 'The document expires soon. Please send a renewed one if you have it.'],
  ['check-expiry', 'The expiry date could not be read. Please send a clearer photo.'],
  ['check-name', 'The name on the document needs to match the name on your application.'],
  ['check-plate', 'The plate number on the document needs to match your vehicle.'],
  ['check-insurance', 'The insurance details are incomplete.'],
  ['check-provider', 'The document details could not be confirmed. Please check and resend it.'],
  ['check-reused-image', 'Please send a new photo of your own original document.'],
  ['check-confidence', 'Some details could not be read. Please send a clearer photo.'],
];

export function driverSafeReason(check: CheckResult): string {
  const match = DRIVER_REASONS.find(([prefix]) => check.id.startsWith(prefix));
  return match?.[1] ?? 'Please check this document and send a clear, valid copy.';
}
