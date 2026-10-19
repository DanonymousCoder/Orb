import { describe, it, expect } from 'vitest';
import { checkPlateConsistency } from '../src/checkPlateConsistency.js';

describe('checkPlateConsistency', () => {
  it('passes when Nigerian plate numbers match despite spacing and hyphens', () => {
    const result = checkPlateConsistency('KJA-428AA', 'kja 428 aa');
    expect(result.status).toBe('pass');
    expect(result.reason).toContain('match across documents');
  });

  it('fails when plate numbers do not match', () => {
    const result = checkPlateConsistency('KJA-428AA', 'APP-891LK');
    expect(result.status).toBe('fail');
    expect(result.reason).toContain('Vehicle plate mismatch');
  });

  it('warns when plate syntax is invalid or corrupt', () => {
    const result = checkPlateConsistency('INVALID12', 'KJA-428AA');
    expect(result.status).toBe('warning');
    expect(result.reason).toContain('does not match standard Nigerian registration format');
  });

  it('works with ExtractedField arrays', () => {
    const docA = [{ name: 'plate_number', value: 'ABJ 102 XY', confidence: 0.99 }];
    const docB = [{ name: 'vehicle_plate', value: 'ABJ-102XY', confidence: 0.91 }];
    const result = checkPlateConsistency(docA, docB);
    expect(result.status).toBe('pass');
  });
});
