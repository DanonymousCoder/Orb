import { describe, it, expect } from 'vitest';
import { checkInsurance } from '../src/checkInsurance.js';

const field = (name: string, value: string) => ({ name, value, confidence: 0.95 });

describe('checkInsurance', () => {
  it('passes when the policy number and insurer are both present', () => {
    const result = checkInsurance([
      field('policy_number', 'POL-WHL-2026-9921'),
      field('insurance_provider', 'Leadway Assurance Co.'),
    ]);

    expect(result.status).toBe('pass');
    expect(result.id).toBe('check-insurance-pass');
    expect(result.reason).toContain('Leadway Assurance Co.');
  });

  it('fails when the policy number was not read', () => {
    const result = checkInsurance([field('insurance_provider', 'Leadway Assurance Co.')]);

    expect(result.status).toBe('fail');
    expect(result.id).toBe('check-insurance-missing-policy');
  });

  it('fails when the insurer name was not read', () => {
    const result = checkInsurance([field('policyNumber', 'POL-1')]);

    expect(result.status).toBe('fail');
    expect(result.id).toBe('check-insurance-missing-provider');
  });
});
