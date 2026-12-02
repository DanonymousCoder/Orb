import { describe, it, expect } from 'vitest';
import { checkExpiry } from '../src/checkExpiry.js';

describe('checkExpiry', () => {
  const referenceDate = new Date('2026-10-01T00:00:00.000Z');

  it('passes when document expiry date is far in the future', () => {
    const fields = [{ name: 'expiry_date', value: '2027-10-01', confidence: 0.98 }];
    const result = checkExpiry(fields, { referenceDate });
    expect(result.status).toBe('pass');
    expect(result.reason).toContain('365 days remaining');
  });

  it('fails when document has already expired', () => {
    const fields = [{ name: 'expiry_date', value: '2026-09-01', confidence: 0.95 }];
    const result = checkExpiry(fields, { referenceDate });
    expect(result.status).toBe('fail');
    expect(result.reason).toContain('Document expired 30 day(s) ago');
  });

  it('warns when document is expiring within the warning threshold window', () => {
    const fields = [{ name: 'expiry_date', value: '2026-10-15', confidence: 0.95 }];
    const result = checkExpiry(fields, { referenceDate, warningWindowDays: 30 });
    expect(result.status).toBe('warning');
    expect(result.reason).toContain('expires soon');
  });

  it('warns when expiry field is missing', () => {
    const fields = [{ name: 'document_number', value: '12345', confidence: 0.9 }];
    const result = checkExpiry(fields, { referenceDate });
    expect(result.status).toBe('warning');
    expect(result.reason).toContain('could not be found');
  });
});

describe('checkExpiry strict dates', () => {
  const run = (value: string) =>
    checkExpiry([{ name: 'expiry_date', value, confidence: 1 }], {
      referenceDate: new Date('2026-12-02T12:00:00Z'),
    });

  it('sends impossible or loosely written dates to a person', () => {
    for (const value of ['2027-02-30', '2027-04-31', '2027-13-01', 'expires 2030', 'LAG 2035', '2030']) {
      expect(run(value).id, value).toBe('check-expiry-invalid');
    }
  });

  it('accepts real dates, including leap days', () => {
    expect(run('2028-02-29').status).toBe('pass');
    expect(run('2027-06-30T00:00:00.000Z').status).toBe('pass');
    expect(run('2026-12-01').status).toBe('fail');
  });
});
