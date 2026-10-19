import type { ExtractedField, CheckResult } from '@orb/shared';

export interface CheckPlateConsistencyOptions {
  /** Field name to look for in extracted fields. Defaults to 'plate_number'. */
  fieldName?: string;
  /** Custom check label. Defaults to 'Plate Number Consistency Check'. */
  label?: string;
}

/**
 * Standard Nigerian vehicle registration plate format:
 * 3 letters (LGA/State code, e.g., KJA, APP, ABJ) + 3 digits (100-999) + 2 letters (AA-ZZ).
 * Commercial/government variations may occasionally have 2 or 3 trailing letters.
 */
const NIGERIAN_PLATE_REGEX = /^[A-Z]{2,3}\d{3}[A-Z]{2,3}$/;

function normalizePlate(plate: string): string {
  return plate.toUpperCase().replace(/[\s\-_.]/g, '');
}

function extractPlateValue(input: string | ExtractedField[], fieldName = 'plate_number'): string {
  if (typeof input === 'string') {
    return input;
  }
  const match = input.find(
    (f) =>
      f.name.toLowerCase() === fieldName.toLowerCase() ||
      f.name.toLowerCase() === 'vehicle_plate' ||
      f.name.toLowerCase() === 'registration_number',
  );
  return match?.value ?? '';
}

/**
 * Pure function: compares Nigerian-style vehicle registration plates across documents
 * or against vehicle registration records.
 */
export function checkPlateConsistency(
  primary: string | ExtractedField[],
  comparison: string | ExtractedField[],
  options: CheckPlateConsistencyOptions = {},
): CheckResult {
  const { fieldName = 'plate_number', label = 'Plate Number Consistency Check' } = options;

  const rawA = extractPlateValue(primary, fieldName).trim();
  const rawB = extractPlateValue(comparison, fieldName).trim();

  if (!rawA || !rawB) {
    return {
      id: 'check-plate-missing',
      label,
      status: 'warning',
      reason: `Could not extract plate number to compare (${!rawA ? 'primary plate missing' : 'comparison plate missing'})`,
      source: 'rule',
    };
  }

  const normA = normalizePlate(rawA);
  const normB = normalizePlate(rawB);

  // Check syntax format validity
  const isValidSyntaxA = NIGERIAN_PLATE_REGEX.test(normA);
  const isValidSyntaxB = NIGERIAN_PLATE_REGEX.test(normB);

  if (!isValidSyntaxA || !isValidSyntaxB) {
    const invalidPlate = !isValidSyntaxA ? rawA : rawB;
    return {
      id: 'check-plate-invalid-format',
      label,
      status: 'warning',
      reason: `Plate number "${invalidPlate}" does not match standard Nigerian registration format (e.g., KJA-123AA)`,
      source: 'rule',
    };
  }

  if (normA === normB) {
    return {
      id: 'check-plate-match-pass',
      label,
      status: 'pass',
      reason: `Plate numbers match across documents: ${normA}`,
      source: 'rule',
    };
  }

  return {
    id: 'check-plate-mismatch',
    label,
    status: 'fail',
    reason: `Vehicle plate mismatch: "${rawA}" does not match "${rawB}"`,
    source: 'rule',
  };
}
