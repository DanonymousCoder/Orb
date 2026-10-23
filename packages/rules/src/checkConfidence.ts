import type { ExtractedField, CheckResult } from '@orb/shared';

export interface CheckConfidenceOptions {
  /** Minimum required confidence score (0 to 1). Defaults to 0.7. */
  threshold?: number;
  /** Custom check label. */
  label?: string;
  /** List of required field names to check. If provided, checks these fields specifically. */
  requiredFields?: string[];
}

/**
 * Pure function: evaluates whether extracted fields on a document meet the minimum
 * confidence threshold and are readable/non-null.
 *
 * Returns a 'warning' status if any required field has confidence below threshold
 * or is missing/null/unreadable, routing the application to 'in_review'.
 */
export function checkFieldConfidence(
  fields: ExtractedField[],
  options: CheckConfidenceOptions = {},
): CheckResult {
  const {
    threshold = 0.7,
    label = 'Field Extraction Confidence Check',
    requiredFields,
  } = options;

  if (requiredFields && requiredFields.length > 0) {
    for (const reqField of requiredFields) {
      const match = fields.find(
        (f) => f.name.toLowerCase() === reqField.toLowerCase(),
      );

      if (
        !match ||
        match.value === null ||
        match.value === undefined ||
        match.value.trim() === '' ||
        match.value.toLowerCase().includes('unreadable')
      ) {
        return {
          id: 'check-confidence-missing',
          label,
          status: 'warning',
          reason: `Required field "${reqField}" is missing, null, or unreadable`,
          source: 'rule',
        };
      }

      if (typeof match.confidence === 'number' && match.confidence < threshold) {
        return {
          id: 'check-confidence-low',
          label,
          status: 'warning',
          reason: `Field "${reqField}" extraction confidence (${Math.round(match.confidence * 100)}%) is below threshold (${Math.round(threshold * 100)}%)`,
          source: 'rule',
        };
      }
    }
  } else {
    for (const f of fields) {
      if (
        f.value === null ||
        f.value === undefined ||
        f.value.trim() === '' ||
        f.value.toLowerCase().includes('unreadable')
      ) {
        return {
          id: 'check-confidence-unreadable',
          label,
          status: 'warning',
          reason: `Field "${f.name}" is missing, null, or unreadable`,
          source: 'rule',
        };
      }

      if (typeof f.confidence === 'number' && f.confidence < threshold) {
        return {
          id: 'check-confidence-low',
          label,
          status: 'warning',
          reason: `Field "${f.name}" extraction confidence (${Math.round(f.confidence * 100)}%) is below threshold (${Math.round(threshold * 100)}%)`,
          source: 'rule',
        };
      }
    }
  }

  return {
    id: 'check-confidence-pass',
    label,
    status: 'pass',
    reason: `All required fields extracted with confidence at or above threshold (${Math.round(threshold * 100)}%)`,
    source: 'rule',
  };
}
