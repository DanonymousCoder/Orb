import type { ExtractedField, CheckResult } from '@orb/shared';

export interface CheckNameConsistencyOptions {
  /** Field name to look for if ExtractedField array is supplied. Defaults to 'full_name' or 'name'. */
  fieldName?: string;
  /** Custom check label. Defaults to 'Name Consistency Check'. */
  label?: string;
}

/**
 * Name parts for comparison. Accents and tone marks are ignored, as Nigerian documents
 * often print names without them, and an apostrophe does not split a name.
 */
export function normalizeNameTokens(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[\p{M}'’‘ʼ`´]/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\s]/gu, ' ') // strip punctuation while keeping unicode letters
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

function extractNameValue(input: string | ExtractedField[], fieldName = 'full_name'): string {
  if (typeof input === 'string') {
    return input;
  }
  const match = input.find(
    (f) =>
      f.name.toLowerCase() === fieldName.toLowerCase() ||
      f.name.toLowerCase() === 'name' ||
      f.name.toLowerCase() === 'applicant_name',
  );
  return match?.value ?? '';
}

/**
 * Pure function: compares names across documents or against applicant primary name,
 * tolerant of token order, case, and title/punctuation variations.
 */
export function checkNameConsistency(
  primary: string | ExtractedField[],
  comparison: string | ExtractedField[],
  options: CheckNameConsistencyOptions = {},
): CheckResult {
  const { fieldName = 'full_name', label = 'Name Consistency Check' } = options;

  const nameA = extractNameValue(primary, fieldName).trim();
  const nameB = extractNameValue(comparison, fieldName).trim();

  const tokensA = normalizeNameTokens(nameA);
  const tokensB = normalizeNameTokens(nameB);

  // A value without a single letter is not a name, and two of them must never "match"
  if (tokensA.length === 0 || tokensB.length === 0) {
    return {
      id: 'check-name-missing',
      label,
      status: 'warning',
      reason: `Could not extract name to compare (${tokensA.length === 0 ? 'primary name missing' : 'comparison name missing'})`,
      source: 'rule',
    };
  }

  // Exact match regardless of case
  if (nameA.toLowerCase() === nameB.toLowerCase()) {
    return {
      id: 'check-name-exact-pass',
      label,
      status: 'pass',
      reason: `Name matches exactly across documents: "${nameA}"`,
      source: 'rule',
    };
  }

  // Sorted token match (e.g. "Okafor Adaeze" vs "Adaeze Okafor")
  const sortedA = [...tokensA].sort().join(' ');
  const sortedB = [...tokensB].sort().join(' ');
  if (sortedA === sortedB) {
    return {
      id: 'check-name-reordered-pass',
      label,
      status: 'pass',
      reason: `Name matches with transposed name order: "${nameA}" and "${nameB}"`,
      source: 'rule',
    };
  }

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  const shared = [...setA].filter((t) => setB.has(t));

  if (shared.length >= 2) {
    // One name contained in the other (e.g. middle name omitted: "Adaeze Grace Okafor"
    // vs "Adaeze Okafor") is the same person written two ways.
    if (shared.length === Math.min(setA.size, setB.size)) {
      return {
        id: 'check-name-partial-pass',
        label,
        status: 'pass',
        reason: `Names share primary components: "${nameA}" and "${nameB}"`,
        source: 'rule',
      };
    }

    // Each name carries a part the other lacks (e.g. relatives sharing two names):
    // only a person can decide.
    return {
      id: 'check-name-partial-review',
      label,
      status: 'warning',
      reason: `Names only partly match, confirm this is the same person: "${nameA}" vs "${nameB}"`,
      source: 'rule',
    };
  }

  return {
    id: 'check-name-mismatch',
    label,
    status: 'fail',
    reason: `Significant name discrepancy detected: "${nameA}" vs "${nameB}"`,
    source: 'rule',
  };
}
