import {
  GoogleGenAI,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import type { DocumentType, ExtractedField } from '@orb/shared';

// gemini-2.5-flash is closed to new API keys; 3.7/3.8-flash timed out under load in testing.
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_RETRY_DELAY_MS = 2_000;
// Rate limits, overload ("high demand") and server errors are worth another try.
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const RETRYABLE_MESSAGE = /high demand|temporar|resource exhausted|timeout|rate limit/i;

const FIELD_HINTS: Record<DocumentType, string[]> = {
  drivers_licence: ['full_name', 'licence_number', 'date_of_birth', 'expiry_date', 'class'],
  vehicle_papers: ['registered_owner', 'plate_number', 'vin', 'engine_number', 'expiry_date'],
  proof_of_ownership: ['registered_owner', 'plate_number', 'vin', 'engine_number', 'expiry_date'],
  receipt: ['policy_number', 'insurance_provider', 'plate_number', 'amount_paid', 'expiry_date'],
  hackney_permit: ['permit_number', 'plate_number', 'issued_to', 'expiry_date'],
  vio_certificate: ['permit_number', 'plate_number', 'issued_to', 'expiry_date'],
  selfie: ['face_detected', 'liveness_score'],
  national_id: ['full_name', 'nin', 'date_of_birth'],
};

const DOCUMENT_SPECIFIC_INSTRUCTIONS: Partial<Record<DocumentType, string>> = {
  hackney_permit: [
    'For a Nigerian Hackney Carriage Permit / Commercial Vehicle Permit (e.g. Lagos State MOT):',
    '- Extract the vehicle registration number / plate number as "plate_number" (printed near "Reg. Number", "Registration Number", or standard Nigerian plate format like "ABC123XY").',
    '- Extract the expiration date as "expiry_date" formatted strictly as YYYY-MM-DD (e.g. "Expiry Date: 17/12/2025" -> "2025-12-17", or month banner "DEC 2025" -> "2025-12-31").',
    '- Extract the permit PIN, File Number, or barcode number as "permit_number" (e.g. "PIN: 000000000000000000" or "File Number: 00000000").',
    '- Extract the vehicle owner or organization name as "issued_to" (e.g. from "Owner\'s Name").',
  ].join(' '),
  vio_certificate: [
    'For a Nigerian Vehicle Inspection Office (VIO) Roadworthiness / Inspection Certificate:',
    '- Extract the vehicle registration number / plate number as "plate_number".',
    '- Extract the certificate expiration date as "expiry_date" formatted strictly as YYYY-MM-DD.',
    '- Extract the inspection or certificate number as "permit_number".',
    '- Extract the vehicle owner or applicant name as "issued_to".',
  ].join(' '),
};

const GLOBAL_FIELD_ALIASES: Record<string, string> = {
  registration_number: 'plate_number',
  reg_number: 'plate_number',
  reg_no: 'plate_number',
  vehicle_reg: 'plate_number',
  vehicle_registration_number: 'plate_number',
  vehicle_plate: 'plate_number',
  plate_no: 'plate_number',
  plate: 'plate_number',
  licence_plate: 'plate_number',
  license_plate: 'plate_number',
  expiration_date: 'expiry_date',
  expiry: 'expiry_date',
  expires: 'expiry_date',
  expire_date: 'expiry_date',
  valid_until: 'expiry_date',
  valid_to: 'expiry_date',
  expiration: 'expiry_date',
};

const MONTH_NAMES: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  sept: '09',
  oct: '10',
  nov: '11',
  dec: '12',
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
};

export function normalizeFieldName(rawName: string, documentType?: DocumentType): string {
  const lower = rawName.trim().toLowerCase();
  if (GLOBAL_FIELD_ALIASES[lower]) {
    return GLOBAL_FIELD_ALIASES[lower];
  }
  if (documentType === 'hackney_permit' || documentType === 'vio_certificate') {
    if (
      [
        'pin',
        'file_number',
        'file_no',
        'permit_no',
        'certificate_number',
        'certificate_no',
        'roadworthiness_number',
      ].includes(lower)
    ) {
      return 'permit_number';
    }
    if (['owner_name', 'owners_name', 'owner', 'holder_name'].includes(lower)) {
      return 'issued_to';
    }
  }
  if (documentType === 'vehicle_papers' || documentType === 'proof_of_ownership') {
    if (['owner_name', 'owners_name', 'owner', 'holder_name', 'issued_to'].includes(lower)) {
      return 'registered_owner';
    }
  }
  return lower;
}

export function normalizeDateValue(raw: string): string {
  // "17th December" reads the same as "17 December"
  const trimmed = raw.trim().replace(/(\d)(st|nd|rd|th)\b/gi, '$1');
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmyMatch && dmyMatch[1] && dmyMatch[2] && dmyMatch[3]) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // DD Mon YYYY or DD-Mon-YYYY (e.g. 17 Dec 2025)
  const dMonYMatch = trimmed.match(/^(\d{1,2})[/-\s]+([a-zA-Z]{3,9})[/-\s]+(\d{4})$/);
  if (dMonYMatch && dMonYMatch[1] && dMonYMatch[2] && dMonYMatch[3]) {
    const [, d, monStr, y] = dMonYMatch;
    const mon = MONTH_NAMES[monStr.toLowerCase()];
    if (mon) {
      return `${y}-${mon}-${d.padStart(2, '0')}`;
    }
  }
  // Month YYYY (e.g. DEC 2025) -> defaults to last day of that month
  const monYMatch = trimmed.match(/^([a-zA-Z]{3,9})[/-\s]+(\d{4})$/);
  if (monYMatch && monYMatch[1] && monYMatch[2]) {
    const [, monStr, y] = monYMatch;
    const mon = MONTH_NAMES[monStr.toLowerCase()];
    if (mon) {
      const yearNum = parseInt(y, 10);
      const monthNum = parseInt(mon, 10);
      const lastDay = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
      return `${y}-${mon}-${String(lastDay).padStart(2, '0')}`;
    }
  }
  return trimmed;
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    fields: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          value: { type: 'string' },
          confidence: { type: 'number' },
        },
        required: ['name', 'value', 'confidence'],
      },
    },
  },
  required: ['fields'],
};

export class ExtractionError extends Error {
  constructor(
    readonly code: 'config' | 'input' | 'provider' | 'invalid_response',
    message: string,
  ) {
    super(message);
    this.name = 'ExtractionError';
  }
}

/** Narrow client so tests can stand in for the Google GenAI SDK. */
export interface VisionModelClient {
  models: {
    generateContent(request: GenerateContentParameters): Promise<GenerateContentResponse>;
  };
}

export interface ExtractFieldsOptions {
  /** Defaults to live when API_MODE=live, otherwise the fixed stub fields. */
  mode?: 'stub' | 'live';
  client?: VisionModelClient;
  apiKey?: string;
  model?: string;
  mimeType?: string;
  /** Calls to make before giving up on a busy or slow model. Defaults to GEMINI_MAX_ATTEMPTS or 3. */
  maxAttempts?: number;
  /** Per-call limit in ms. Defaults to GEMINI_TIMEOUT_MS or 30000. */
  timeoutMs?: number;
  /** Base wait between attempts in ms, doubled each retry. */
  retryDelayMs?: number;
}

let sharedClient: GoogleGenAI | undefined;
let sharedKey: string | undefined;

function getGeminiClient(apiKey: string): GoogleGenAI {
  if (!sharedClient || sharedKey !== apiKey) {
    sharedClient = new GoogleGenAI({ apiKey });
    sharedKey = apiKey;
  }
  return sharedClient;
}

/**
 * Reads structured fields from a document image.
 * Stub mode returns fixed fields and ignores the bytes, which keeps local
 * review and the test suite deterministic. Live mode calls Gemini and never
 * invents a value the model did not return.
 */
export async function extractFields(
  imageBuffer: Buffer,
  documentType: DocumentType,
  options: ExtractFieldsOptions = {},
): Promise<ExtractedField[]> {
  const mode = options.mode ?? (process.env.API_MODE === 'live' ? 'live' : 'stub');
  if (mode === 'stub') {
    return stubFields(documentType);
  }
  return extractWithGemini(imageBuffer, documentType, options);
}

async function extractWithGemini(
  imageBuffer: Buffer,
  documentType: DocumentType,
  options: ExtractFieldsOptions,
): Promise<ExtractedField[]> {
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY ?? '';
  if (!options.client && !apiKey) {
    throw new ExtractionError('config', 'API_MODE=live requires GEMINI_API_KEY');
  }
  if (imageBuffer.length === 0) {
    throw new ExtractionError('input', 'A document image is required when API_MODE=live');
  }

  const client = options.client ?? getGeminiClient(apiKey);
  let model = options.model ?? (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);
  const mimeType = options.mimeType || 'image/jpeg';
  const hints = FIELD_HINTS[documentType];
  const specificGuidance = DOCUMENT_SPECIFIC_INSTRUCTIONS[documentType] ?? '';
  const maxAttempts = Math.max(
    1,
    options.maxAttempts ?? (Number(process.env.GEMINI_MAX_ATTEMPTS) || DEFAULT_MAX_ATTEMPTS),
  );
  const timeoutMs =
    options.timeoutMs ?? (Number(process.env.GEMINI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS);
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  const request = (): Promise<GenerateContentResponse> =>
    client.models.generateContent({
      model,
      contents: [
        { inlineData: { mimeType, data: imageBuffer.toString('base64') } },
        {
          text: [
            `Read this Nigerian ${documentType.replaceAll('_', ' ')} document.`,
            specificGuidance,
            'Extract only text that is visibly printed. Do not guess missing values.',
            `Prefer these field names when they apply: ${hints.join(', ')}.`,
            'Dates must be YYYY-MM-DD. confidence is a number from 0 to 1.',
            'Return JSON {"fields":[{"name":"","value":"","confidence":0}]}.',
          ]
            .filter(Boolean)
            .join(' '),
        },
      ],
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseJsonSchema: RESPONSE_SCHEMA,
        abortSignal: AbortSignal.timeout(timeoutMs),
      },
    });

  let response: GenerateContentResponse | undefined;
  for (let attempt = 1; !response; attempt++) {
    try {
      response = await request();
    } catch (err) {
      console.error(
        `[Gemini Extraction Error attempt ${attempt}]:`,
        err instanceof Error ? err.message : String(err),
      );
      if (attempt >= maxAttempts || !isRetryable(err)) {
        throw new ExtractionError('provider', 'could not read, please retake');
      }
      const status = isRecord(err) && typeof err.status === 'number' ? err.status : undefined;
      if (status === 503 && model === 'gemini-3.5-flash') {
        model = 'gemini-3.5-flash-lite';
      }
      await delay(retryDelayMs * 2 ** (attempt - 1));
    }
  }

  const text = response.text?.trim();
  if (!text) {
    throw new ExtractionError('invalid_response', 'could not read, please retake');
  }
  return parseModelFields(text, documentType);
}

function isRetryable(err: unknown): boolean {
  if (!isRecord(err)) return false;
  if (typeof err.status === 'number') return RETRYABLE_STATUSES.has(err.status);
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return true;
  return typeof err.message === 'string' && RETRYABLE_MESSAGE.test(err.message);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseModelFields(raw: string, documentType?: DocumentType): ExtractedField[] {
  const unwrapped = unwrapJson(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(unwrapped);
  } catch {
    throw new ExtractionError('invalid_response', 'could not read, please retake');
  }

  const list = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.fields)
      ? parsed.fields
      : null;
  if (!list) {
    throw new ExtractionError('invalid_response', 'could not read, please retake');
  }

  const fields: ExtractedField[] = [];
  for (const entry of list) {
    const field = parseField(entry, documentType);
    if (field) fields.push(field);
  }
  if (fields.length === 0) {
    throw new ExtractionError('invalid_response', 'could not read, please retake');
  }
  return fields;
}

function parseField(entry: unknown, documentType?: DocumentType): ExtractedField | undefined {
  if (!isRecord(entry)) return undefined;
  if (typeof entry.name !== 'string' || typeof entry.value !== 'string') return undefined;

  const name = normalizeFieldName(entry.name, documentType);
  let value = entry.value.trim();
  if (!/^[a-z0-9_]{1,64}$/.test(name) || value.length === 0 || value.length > 300) {
    return undefined;
  }

  if (name.includes('date') || name.includes('expiry') || name.includes('birth')) {
    value = normalizeDateValue(value);
  }

  if (name === 'plate_number') {
    value = value.toUpperCase().replace(/\s+/g, '');
  }

  const confidence = typeof entry.confidence === 'number' ? entry.confidence : Number.NaN;
  if (!Number.isFinite(confidence)) return undefined;

  return {
    name,
    value,
    confidence: Math.min(1, Math.max(0, confidence)),
  };
}

function unwrapJson(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return (fenced?.[1] ?? trimmed).trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stubFields(documentType: DocumentType): ExtractedField[] {
  switch (documentType) {
    case 'drivers_licence':
      return [
        { name: 'full_name', value: 'Adaeze Okafor', confidence: 0.98 },
        { name: 'licence_number', value: 'AAA1234567890', confidence: 0.96 },
        { name: 'date_of_birth', value: '1992-05-14', confidence: 0.94 },
        { name: 'expiry_date', value: '2028-01-09', confidence: 0.97 },
        { name: 'class', value: 'C', confidence: 0.92 },
      ];

    case 'vehicle_papers':
    case 'proof_of_ownership':
      return [
        { name: 'registered_owner', value: 'Adaeze Okafor', confidence: 0.95 },
        { name: 'plate_number', value: 'KJA-428AA', confidence: 0.99 },
        { name: 'vin', value: 'JT2BF22K1W0123456', confidence: 0.93 },
        { name: 'engine_number', value: '2NZ-FE489201', confidence: 0.91 },
        { name: 'expiry_date', value: '2027-06-30', confidence: 0.95 },
      ];

    case 'receipt':
      return [
        { name: 'policy_number', value: 'POL-WHL-2026-9921', confidence: 0.94 },
        { name: 'insurance_provider', value: 'Leadway Assurance Co.', confidence: 0.97 },
        { name: 'plate_number', value: 'KJA-428AA', confidence: 0.98 },
        { name: 'amount_paid', value: '₦45,000.00', confidence: 0.99 },
        { name: 'expiry_date', value: '2027-06-30', confidence: 0.93 },
      ];

    case 'hackney_permit':
    case 'vio_certificate':
      return [
        { name: 'permit_number', value: 'HKN-LAG-2026-88', confidence: 0.92 },
        { name: 'plate_number', value: 'KJA-428AA', confidence: 0.97 },
        { name: 'issued_to', value: 'Adaeze Okafor', confidence: 0.94 },
        { name: 'expiry_date', value: '2027-11-01', confidence: 0.96 },
      ];

    case 'selfie':
      return [
        { name: 'face_detected', value: 'true', confidence: 0.99 },
        { name: 'liveness_score', value: '0.98', confidence: 0.98 },
      ];

    case 'national_id':
      return [
        { name: 'full_name', value: 'Adaeze Okafor', confidence: 0.96 },
        { name: 'nin', value: '12345678901', confidence: 0.98 },
        { name: 'date_of_birth', value: '1992-05-14', confidence: 0.95 },
      ];

    default:
      return [
        { name: 'document_type', value: String(documentType), confidence: 0.9 },
        { name: 'status', value: 'extracted', confidence: 0.85 },
      ];
  }
}
