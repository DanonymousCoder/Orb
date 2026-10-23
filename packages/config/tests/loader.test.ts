import { describe, it, expect } from 'vitest';
import { loadBusinessConfig, listBusinessConfigs } from '../src/loader.js';
import { BusinessConfigSchema } from '../src/schema.js';

describe('packages/config loader', () => {
  it('loads and validates wheelers configuration successfully', () => {
    const config = loadBusinessConfig('wheelers');
    expect(config.id).toBe('wheelers');
    expect(config.rules.checkInsurance).toBe(false);
    expect(config.rules.checkProvider).toBe(false);
    expect(config.rules.expiryWarningWindowDays).toBe(30);
    expect(config.requiredDocuments.map((d) => d.type)).toEqual([
      'hackney_permit',
      'vio_certificate',
    ]);
  });

  it('loads and validates bux configuration successfully', () => {
    const config = loadBusinessConfig('bux');
    expect(config.id).toBe('bux');
    expect(config.rules.checkInsurance).toBe(false);
    expect(config.rules.expiryWarningWindowDays).toBe(14);
    expect(config.requiredDocuments.length).toBe(2);
  });

  it('throws a helpful error when an unknown business ID is requested', () => {
    expect(() => loadBusinessConfig('unknown_biz')).toThrowError(
      /Unknown business configuration "unknown_biz"/,
    );
  });

  it('lists all registered configs', () => {
    const configs = listBusinessConfigs();
    expect(configs.length).toBe(2);
    expect(configs.map((c) => c.id)).toContain('wheelers');
    expect(configs.map((c) => c.id)).toContain('bux');
  });

  it('rejects invalid schema structures', () => {
    expect(() =>
      BusinessConfigSchema.parse({
        id: '',
        name: 'Invalid',
        description: 'Test',
        requiredDocuments: [],
      }),
    ).toThrow();
  });
});
