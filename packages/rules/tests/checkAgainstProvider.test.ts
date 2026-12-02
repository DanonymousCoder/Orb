import { describe, it, expect } from 'vitest';
import { checkAgainstProvider } from '../src/checkAgainstProvider.js';

describe('checkAgainstProvider', () => {
  it('passes when extracted document ID matches government provider database', () => {
    const fields = [
      { name: 'licence_number', value: 'AAA1234567890', confidence: 0.98 },
      { name: 'full_name', value: 'Musa Bello', confidence: 0.96 },
    ];
    const providerData = {
      licenceNumber: 'AAA1234567890',
      fullName: 'Bello Musa',
      status: 'active' as const,
    };
    const result = checkAgainstProvider(fields, providerData);
    expect(result.status).toBe('pass');
    expect(result.source).toBe('provider');
    expect(result.reason).toContain('Successfully confirmed and matched');
  });

  it('fails when provider indicates record is not found in registry', () => {
    const fields = [{ name: 'licence_number', value: 'FAKE9999999', confidence: 0.9 }];
    const providerData = {
      licenceNumber: 'FAKE9999999',
      status: 'not_found' as const,
    };
    const result = checkAgainstProvider(fields, providerData);
    expect(result.status).toBe('fail');
    expect(result.source).toBe('provider');
    expect(result.reason).toContain('not found in official registry');
  });

  it('fails when provider licence number does not match extracted licence', () => {
    const fields = [{ name: 'licence_number', value: 'AAA1111111111', confidence: 0.94 }];
    const providerData = {
      licenceNumber: 'BBB2222222222',
      status: 'active' as const,
    };
    const result = checkAgainstProvider(fields, providerData);
    expect(result.status).toBe('fail');
    expect(result.reason).toContain('does not match official registry record');
  });
});

describe('checkAgainstProvider expiry', () => {
  it('fails an expired registry record even when the number matches', () => {
    const result = checkAgainstProvider(
      [{ name: 'licence_number', value: 'AAA1', confidence: 1 }],
      { licenceNumber: 'AAA1', status: 'expired' },
    );
    expect(result.status).toBe('fail');
    expect(result.id).toBe('check-provider-expired');
  });
});
