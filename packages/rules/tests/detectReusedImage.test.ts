import { describe, it, expect } from 'vitest';
import { detectReusedImage, computeHexHammingDistance } from '../src/detectReusedImage.js';

describe('detectReusedImage', () => {
  it('computes hamming distance correctly between hex strings', () => {
    // 0000 vs 0001 -> 1 bit difference
    expect(computeHexHammingDistance('0', '1')).toBe(1);
    // ffff vs 0000 -> 16 bits difference
    expect(computeHexHammingDistance('ffff', '0000')).toBe(16);
    // exact match -> 0
    expect(computeHexHammingDistance('a1b2c3d4', 'a1b2c3d4')).toBe(0);
  });

  it('passes when image fingerprint is unique', () => {
    const currentHash = 'a1b2c3d4e5f60718';
    const seen = [
      { hash: 'ffffffffffffffff', applicationId: 'app-001', applicantName: 'Adaeze Okafor' },
    ];
    const result = detectReusedImage(currentHash, seen);
    expect(result.status).toBe('pass');
    expect(result.reason).toContain('fingerprint is unique');
  });

  it('fails when exact duplicate image hash was previously submitted', () => {
    const currentHash = 'a1b2c3d4e5f60718';
    const seen = [
      { hash: 'a1b2c3d4e5f60718', applicationId: 'app-999', applicantName: 'Previous Fraudster' },
    ];
    const result = detectReusedImage(currentHash, seen);
    expect(result.status).toBe('fail');
    expect(result.reason).toContain(
      'Exact identical image previously submitted in application app-999',
    );
  });

  it('fails when near-identical image within Hamming threshold is detected', () => {
    // 1 bit difference
    const currentHash = '1111111111111110';
    const seen = [
      { hash: '1111111111111111', applicationId: 'app-888', applicantName: 'Suspicious Case' },
    ];
    const result = detectReusedImage(currentHash, seen, { maxHammingDistance: 5 });
    expect(result.status).toBe('fail');
    expect(result.reason).toContain('Near-identical duplicate document detected');
  });
});

describe('detectReusedImage with file digests', () => {
  const seen = [
    { hash: 'ffff0000', contentHash: 'aaa', applicationId: 'app-1', applicantName: 'Someone' },
  ];

  it('fails the identical file without naming the other applicant', () => {
    const result = detectReusedImage(undefined, seen, { contentHash: 'aaa' });
    expect(result.status).toBe('fail');
    expect(result.reason).not.toContain('Someone');
  });

  it('only warns when different files look alike', () => {
    expect(detectReusedImage('ffff0001', seen, { contentHash: 'bbb' }).status).toBe('warning');
  });

  it('warns when an image could not be fingerprinted', () => {
    expect(detectReusedImage(undefined, seen, { contentHash: 'bbb' }).status).toBe('warning');
  });
});
