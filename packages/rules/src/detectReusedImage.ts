import type { CheckResult } from '@orb/shared';

export interface PreviouslySeenHashRecord {
  hash: string;
  applicationId: string;
  documentId?: string;
  documentType?: string;
  applicantName?: string;
}

export interface DetectReusedImageOptions {
  /** Maximum Hamming distance to consider an image a duplicate/reused copy. Defaults to 5. */
  maxHammingDistance?: number;
  /** Custom check label. Defaults to 'Image Reuse / Fraud Detection'. */
  label?: string;
}

/**
 * Computes Hamming distance between two hex string perceptual hashes.
 */
export function computeHexHammingDistance(hashA: string, hashB: string): number {
  const cleanA = hashA.trim().toLowerCase().replace(/^0x/, '');
  const cleanB = hashB.trim().toLowerCase().replace(/^0x/, '');

  if (cleanA.length !== cleanB.length) {
    // If lengths differ, penalize based on length difference
    return Math.max(cleanA.length, cleanB.length) * 4;
  }

  let distance = 0;
  for (let i = 0; i < cleanA.length; i++) {
    const intA = parseInt(cleanA[i] ?? '0', 16);
    const intB = parseInt(cleanB[i] ?? '0', 16);
    let xor = intA ^ intB;
    // Count bits in xor
    while (xor > 0) {
      distance += xor & 1;
      xor >>= 1;
    }
  }
  return distance;
}

/**
 * Pure function: compares a document's perceptual image hash against previously seen hashes
 * to detect fraudulent reuse of receipts, certificates, or vehicle papers.
 */
export function detectReusedImage(
  currentHash: string | undefined,
  previouslySeenHashes: PreviouslySeenHashRecord[] = [],
  options: DetectReusedImageOptions = {},
): CheckResult {
  const { maxHammingDistance = 5, label = 'Image Reuse Detection' } = options;

  if (!currentHash || !currentHash.trim()) {
    return {
      id: 'check-reused-image-no-hash',
      label,
      status: 'pass',
      reason: 'No perceptual fingerprint available for image comparison',
      source: 'rule',
    };
  }

  const cleanCurrent = currentHash.trim().toLowerCase().replace(/^0x/, '');

  for (const record of previouslySeenHashes) {
    const cleanRecord = record.hash.trim().toLowerCase().replace(/^0x/, '');
    const distance = computeHexHammingDistance(cleanCurrent, cleanRecord);

    if (distance === 0) {
      const applicantRef = record.applicantName ? ` (${record.applicantName})` : '';
      return {
        id: 'check-reused-image-exact',
        label,
        status: 'fail',
        reason: `Exact identical image previously submitted in application ${record.applicationId}${applicantRef}`,
        source: 'rule',
      };
    }

    if (distance <= maxHammingDistance) {
      const applicantRef = record.applicantName ? ` (${record.applicantName})` : '';
      return {
        id: 'check-reused-image-similar',
        label,
        status: 'fail',
        reason: `Near-identical duplicate document detected (Hamming distance ${distance}) matching application ${record.applicationId}${applicantRef}`,
        source: 'rule',
      };
    }
  }

  return {
    id: 'check-reused-image-unique',
    label,
    status: 'pass',
    reason: `Image visual fingerprint is unique across ${previouslySeenHashes.length} previously verified document(s)`,
    source: 'rule',
  };
}
