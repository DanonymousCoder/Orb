import { describe, it, expect } from 'vitest';
import { checkNameConsistency } from '../src/checkNameConsistency.js';

describe('checkNameConsistency', () => {
  it('passes when names match exactly', () => {
    const result = checkNameConsistency('Adaeze Okafor', 'Adaeze Okafor');
    expect(result.status).toBe('pass');
    expect(result.reason).toContain('matches exactly');
  });

  it('passes when name order is transposed (Nigerian standard surname first/last)', () => {
    const result = checkNameConsistency('Adaeze Okafor', 'Okafor Adaeze');
    expect(result.status).toBe('pass');
    expect(result.reason).toContain('transposed');
  });

  it('passes with case differences and punctuation', () => {
    const result = checkNameConsistency('MUSA BELLO', 'Bello, Musa');
    expect(result.status).toBe('pass');
  });

  it('fails when names represent different individuals', () => {
    const result = checkNameConsistency('Adaeze Okafor', 'Chinedu Eze');
    expect(result.status).toBe('fail');
    expect(result.reason).toContain('discrepancy detected');
  });

  it('extracts values from ExtractedField arrays properly', () => {
    const docA = [{ name: 'full_name', value: 'Babajide Sanwo', confidence: 0.95 }];
    const docB = [{ name: 'applicant_name', value: 'Sanwo Babajide', confidence: 0.92 }];
    const result = checkNameConsistency(docA, docB);
    expect(result.status).toBe('pass');
  });
});

describe('checkNameConsistency partial matches', () => {
  it('passes when only a middle name is omitted', () => {
    expect(checkNameConsistency('Adaeze Grace Okafor', 'Okafor Adaeze').status).toBe('pass');
  });

  it('asks for review when each name has a part the other lacks', () => {
    expect(checkNameConsistency('Musa Ibrahim Bello', 'Aisha Ibrahim Bello').status).toBe(
      'warning',
    );
  });

  it('does not count a repeated word twice', () => {
    expect(checkNameConsistency('Bello Bello', 'Musa Bello').status).toBe('fail');
  });
});

describe('checkNameConsistency spelling variants', () => {
  it('never matches values that contain no letters', () => {
    expect(checkNameConsistency('123', '456').status).toBe('warning');
    expect(checkNameConsistency('---', '...').status).toBe('warning');
    expect(checkNameConsistency('Musa Bello', '0000').status).toBe('warning');
  });

  it('ignores tone marks and how they are encoded', () => {
    const marked = 'Adébáyọ̀ Ọláwálé';
    expect(checkNameConsistency(marked, 'Adebayo Olawale').status).toBe('pass');
    expect(checkNameConsistency(marked.normalize('NFD'), marked.normalize('NFC')).status).toBe('pass');
  });

  it('treats apostrophe variants as the same name', () => {
    expect(checkNameConsistency("Chidi O'Brien", 'Chidi OBrien').status).toBe('pass');
    expect(checkNameConsistency("Femi O'Neil", "Tunde O'Brien").status).toBe('fail');
  });
});
