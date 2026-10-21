import type { KycProvider, KycRecord } from './kyc.interface.js';

const KYC_STATUSES = ['active', 'expired', 'suspended', 'not_found'] as const;
type KycStatus = (typeof KYC_STATUSES)[number];

export class KycConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KycConfigError';
  }
}

/**
 * Live registry adapter. The provider base URL is expected to implement:
 *   POST /licences/verify  { licenceNumber, dateOfBirth? }
 *   POST /plates/lookup    { plateNumber }
 *   POST /vins/lookup      { vin }
 * with `Authorization: Bearer <KYC_API_KEY>` and a JSON KycRecord body.
 */
export class HttpKycProvider implements KycProvider {
  public readonly name = 'OrbHttpKycAdapter';
  public readonly mode = 'live' as const;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  verifyLicence(licenceNumber: string, dob?: string): Promise<KycRecord> {
    return this.post('/licences/verify', {
      licenceNumber,
      ...(dob ? { dateOfBirth: dob } : {}),
    });
  }

  lookupPlate(plateNumber: string): Promise<KycRecord> {
    return this.post('/plates/lookup', { plateNumber });
  }

  lookupVin(vin: string): Promise<KycRecord> {
    return this.post('/vins/lookup', { vin });
  }

  private async post(path: string, body: Record<string, string>): Promise<KycRecord> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new Error(`KYC request to ${path} failed`);
    }

    if (!response.ok) {
      throw new Error(`KYC request to ${path} failed (${response.status})`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error(`KYC response from ${path} was not JSON`);
    }
    return parseKycRecord(payload);
  }
}

export function createLiveKycProvider(env: NodeJS.ProcessEnv = process.env): HttpKycProvider {
  const baseUrl = env.KYC_API_BASE_URL?.trim().replace(/\/$/, '');
  const apiKey = env.KYC_API_KEY?.trim();
  if (!baseUrl || !apiKey) {
    throw new KycConfigError('KYC_MODE=live requires KYC_API_BASE_URL and KYC_API_KEY');
  }
  return new HttpKycProvider(baseUrl, apiKey);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function parseMetadata(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) return undefined;
  const metadata: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') metadata[key] = entry;
  }
  return Object.keys(metadata).length > 0 ? metadata : undefined;
}

function parseKycRecord(body: unknown): KycRecord {
  if (!isRecord(body)) {
    throw new Error('KYC response was not an object');
  }
  const payload = isRecord(body.data) ? body.data : body;
  const status = payload.status;
  if (typeof status !== 'string' || !KYC_STATUSES.includes(status as KycStatus)) {
    throw new Error('KYC response status is missing or invalid');
  }
  const kycStatus = status as KycStatus;

  const matched =
    typeof payload.matched === 'boolean' ? payload.matched : kycStatus !== 'not_found';

  return {
    matched,
    status: kycStatus,
    fullName: optionalString(payload.fullName),
    idNumber: optionalString(payload.idNumber),
    issuedAt: optionalString(payload.issuedAt),
    expiresAt: optionalString(payload.expiresAt),
    metadata: parseMetadata(payload.metadata),
  };
}
