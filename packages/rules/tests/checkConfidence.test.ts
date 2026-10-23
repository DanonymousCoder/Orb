import { describe, it, expect } from 'vitest';
import { checkFieldConfidence } from '../src/checkConfidence.js';
import type { ExtractedField } from '@orb/shared';

describe('checkFieldConfidence', () => {
  const highConfidenceFields: ExtractedField[] = [
    { name: 'permit_number', value: 'HK-99881', confidence: 0.95 },
    { name: 'plate_number', value: 'KJA123AA', confidence: 0.92 },
    { name: 'issued_to', value: 'Babajide Adeleke', confidence: 0.88 },
    { name: 'expiry_date', value: '2027-10-20', confidence: 0.91 },
  ];

  it('passes when all required fields exceed default threshold of 0.7', () => {
    const result = checkFieldConfidence(highConfidenceFields, {
      requiredFields: ['permit_number', 'plate_number', 'issued_to', 'expiry_date'],
    });

    expect(result.status).toBe('pass');
    expect(result.reason).toContain('70%');
  });

  it('returns warning when a required field has confidence below default threshold (0.7)', () => {
    const fieldsWithLowConfidence: ExtractedField[] = [
      { name: 'permit_number', value: 'HK-99881', confidence: 0.95 },
      { name: 'plate_number', value: 'KJA123AA', confidence: 0.65 }, // < 0.7
      { name: 'issued_to', value: 'Babajide Adeleke', confidence: 0.88 },
      { name: 'expiry_date', value: '2027-10-20', confidence: 0.91 },
    ];

    const result = checkFieldConfidence(fieldsWithLowConfidence, {
      requiredFields: ['permit_number', 'plate_number', 'issued_to', 'expiry_date'],
    });

    expect(result.status).toBe('warning');
    expect(result.id).toBe('check-confidence-low');
    expect(result.reason).toContain('plate_number');
    expect(result.reason).toContain('65%');
  });

  it('returns warning when a required field is missing or null or unreadable', () => {
    const unreadableFields: ExtractedField[] = [
      { name: 'permit_number', value: '[unreadable]', confidence: 0.4 },
      { name: 'plate_number', value: 'KJA123AA', confidence: 0.92 },
    ];

    const result = checkFieldConfidence(unreadableFields, {
      requiredFields: ['permit_number', 'plate_number'],
    });

    expect(result.status).toBe('warning');
    expect(result.id).toBe('check-confidence-missing');
    expect(result.reason).toContain('permit_number');
  });

  it('respects a custom configurable threshold', () => {
    const fields: ExtractedField[] = [
      { name: 'permit_number', value: 'HK-99881', confidence: 0.75 },
    ];

    // Passes at default 0.7
    expect(checkFieldConfidence(fields, { threshold: 0.7 }).status).toBe('pass');

    // Fails with warning at higher custom threshold of 0.8
    const strictResult = checkFieldConfidence(fields, { threshold: 0.8 });
    expect(strictResult.status).toBe('warning');
    expect(strictResult.reason).toContain('75%');
    expect(strictResult.reason).toContain('80%');
  });
});
