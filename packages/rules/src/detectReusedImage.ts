import type { CheckResult } from '@orb/shared';

export interface PreviouslySeenHashRecord {
  hash: string;
  applicationId: string;
  documentId?: string;
  documentType?: string;
  applicantName?: string;
  /** Digest of the file bytes, when known. */
  contentHash?: string;
}

export interface DetectReusedImageOptions {
  /** Maximum Hamming distance to consider an image a duplicate/reused copy. Defaults to 5. */
  maxHammingDistance?: number;
  /** Custom check label. Defaults to 'Image Reuse / Fraud Detection'. */
  label?: string;
  /** Digest of the current file bytes. Identical digests mean the very same file. */
  contentHash?: string;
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
 * Pure function: compares a document's fingerprints against previously seen documents
 * to detect fraudulent reuse of receipts, certificates, or vehicle papers.
 *
 * Reasons never name the other applicant: they can reach people who must not see it.
 *
 * When both sides carry a content digest and the digests differ, a close perceptual
 * match only warns, because two different documents printed on the same template
 * can look alike. Without digests, a close perceptual match fails.
 */
export function detectReusedImage(
  currentHash: string | undefined,
  previouslySeenHashes: PreviouslySeenHashRecord[] = [],
  options: DetectReusedImageOptions = {},
): CheckResult {
  const { maxHammingDistance = 5, label = 'Image Reuse Detection', contentHash } = options;

  if (contentHash) {
    const sameFile = previouslySeenHashes.find((r) => r.contentHash === contentHash);
    if (sameFile) {
      return {
        id: 'check-reused-image-exact',
        label,
        status: 'fail',
        reason: `Exact identical image previously submitted in application ${sameFile.applicationId}`,
        source: 'rule',
      };
    }
  }

  if (!currentHash || !currentHash.trim()) {
    return {
      id: 'check-reused-image-no-hash',
      label,
      status: 'warning',
      reason: 'This file could not be fingerprinted, so image reuse was not checked',
      source: 'rule',
    };
  }

  const cleanCurrent = currentHash.trim().toLowerCase().replace(/^0x/, '');
  let lookalike: CheckResult | undefined;

  for (const record of previouslySeenHashes) {
    if (!record.hash) continue;
    const cleanRecord = record.hash.trim().toLowerCase().replace(/^0x/, '');
    const distance = computeHexHammingDistance(cleanCurrent, cleanRecord);
    if (distance > maxHammingDistance) continue;

    if (contentHash && record.contentHash) {
      lookalike ??= {
        id: 'check-reused-image-lookalike',
        label,
        status: 'warning',
        reason: `Image looks very similar to one in application ${record.applicationId}; compare them before approving`,
        source: 'rule',
      };
      continue;
    }

    return distance === 0
      ? {
          id: 'check-reused-image-exact',
          label,
          status: 'fail',
          reason: `Exact identical image previously submitted in application ${record.applicationId}`,
          source: 'rule',
        }
      : {
          id: 'check-reused-image-similar',
          label,
          status: 'fail',
          reason: `Near-identical duplicate document detected (Hamming distance ${distance}) matching application ${record.applicationId}`,
          source: 'rule',
        };
  }

  if (lookalike) return lookalike;

  return {
    id: 'check-reused-image-unique',
    label,
    status: 'pass',
    reason: `Image visual fingerprint is unique across ${previouslySeenHashes.length} previously verified document(s)`,
    source: 'rule',
  };
}
