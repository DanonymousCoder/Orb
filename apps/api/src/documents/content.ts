const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024;

export class DocumentContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentContentError';
  }
}

/** Decodes a raw base64 payload or a data-URL (`data:image/jpeg;base64,...`). */
export function decodeDocumentPayload(contentBase64: string): Buffer {
  const trimmed = contentBase64.trim();
  if (!trimmed) {
    throw new DocumentContentError('Document content is empty');
  }

  const payload =
    trimmed.startsWith('data:') && trimmed.includes(',')
      ? trimmed.slice(trimmed.indexOf(',') + 1)
      : trimmed;
  const normalized = payload.replace(/\s/g, '');
  if (normalized.length === 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    throw new DocumentContentError('Document content is not valid base64');
  }

  const buffer = Buffer.from(normalized, 'base64');
  if (buffer.length === 0) {
    throw new DocumentContentError('Document content is empty');
  }
  if (buffer.length > MAX_DOCUMENT_BYTES) {
    throw new DocumentContentError('Document is larger than 8 MB');
  }
  return buffer;
}

export type ImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic';

/**
 * Identifies a supported image from its leading bytes. The client's claimed type is
 * never trusted: the stored type is later sent to a reviewer's browser.
 */
export function detectImageType(buffer: Buffer): ImageMimeType | undefined {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  if (
    buffer.toString('latin1', 4, 8) === 'ftyp' &&
    /^(heic|heix|heif|mif1|msf1|hevc)$/.test(buffer.toString('latin1', 8, 12))
  ) {
    return 'image/heic';
  }
  return undefined;
}

/** Object name safe to hand to storage. Drops directories and odd characters. */
export function buildStoragePath(
  applicationId: string,
  documentId: string,
  fileName: string,
): string {
  const base = fileName.split(/[/\\]/).pop() ?? 'document';
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'document';
  return `documents/${applicationId}/${documentId}_${safe}`;
}

export function createDocumentId(): string {
  return `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
