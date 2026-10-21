import type { ExtractedField, CheckResult } from '@orb/shared';

export interface CheckInsuranceOptions {
  /** Custom check label. Defaults to 'Insurance Policy Check'. */
  label?: string;
}

function fieldValue(fields: ExtractedField[], names: string[]): string {
  const wanted = new Set(names.map((name) => name.toLowerCase().replace(/_/g, '')));
  const match = fields.find((field) => wanted.has(field.name.toLowerCase().replace(/_/g, '')));
  return match?.value.trim() ?? '';
}

/**
 * Pure function: a policy counts as valid only when both the policy number
 * and the insurer were read from the document. Expiry and plate matching
 * stay in their own checks.
 */
export function checkInsurance(
  fields: ExtractedField[],
  options: CheckInsuranceOptions = {},
): CheckResult {
  const { label = 'Insurance Policy Check' } = options;
  const policyNumber = fieldValue(fields, ['policy_number', 'policy_no']);
  const insurer = fieldValue(fields, ['insurance_provider', 'insurer']);

  if (!policyNumber) {
    return {
      id: 'check-insurance-missing-policy',
      label,
      status: 'fail',
      reason: 'Insurance document has no policy number, so the policy cannot be confirmed',
      source: 'rule',
    };
  }

  if (!insurer) {
    return {
      id: 'check-insurance-missing-provider',
      label,
      status: 'fail',
      reason: 'Insurance policy number was read, but the insurer name is missing',
      source: 'rule',
    };
  }

  return {
    id: 'check-insurance-pass',
    label,
    status: 'pass',
    reason: `Insurance policy number is present and the insurer is ${insurer}`,
    source: 'rule',
  };
}
