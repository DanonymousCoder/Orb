import {
  GoogleGenAI,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import type { DocumentType, ExtractedField } from '@orb/shared';

const DEFAULT_MODEL = 'gemini-2.5-flash';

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
  const model = options.model ?? process.env.GEMINI_MODEL ?? DEFAULT_MODEL;
  const mimeType = options.mimeType || 'image/jpeg';
  const hints = FIELD_HINTS[documentType];

  let response: GenerateContentResponse;
  try {
    response = await client.models.generateContent({
      model,
      contents: [
        { inlineData: { mimeType, data: imageBuffer.toString('base64') } },
        {
          text: [
            `Read this Nigerian ${documentType.replaceAll('_', ' ')} document.`,
            'Extract only text that is visibly printed. Do not guess missing values.',
            `Prefer these field names when they apply: ${hints.join(', ')}.`,
            'Dates must be YYYY-MM-DD. confidence is a number from 0 to 1.',
            'Return JSON {"fields":[{"name":"","value":"","confidence":0}]}.',
          ].join(' '),
        },
      ],
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseJsonSchema: RESPONSE_SCHEMA,
      },
    });
  } catch {
    throw new ExtractionError('provider', 'Vision extraction request failed');
  }

  const text = response.text?.trim();
  if (!text) {
    throw new ExtractionError('invalid_response', 'Vision model returned no fields');
  }
  return parseModelFields(text);
}

function parseModelFields(raw: string): ExtractedField[] {
  const unwrapped = unwrapJson(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(unwrapped);
  } catch {
    throw new ExtractionError('invalid_response', 'Vision model returned non-JSON output');
  }

  const list = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.fields)
      ? parsed.fields
      : null;
  if (!list) {
    throw new ExtractionError('invalid_response', 'Vision model JSON did not contain fields');
  }

  const fields: ExtractedField[] = [];
  for (const entry of list) {
    const field = parseField(entry);
    if (field) fields.push(field);
  }
  if (fields.length === 0 && list.length > 0) {
    throw new ExtractionError('invalid_response', 'Vision model fields could not be read');
  }
  return fields;
}

function parseField(entry: unknown): ExtractedField | undefined {
  if (!isRecord(entry)) return undefined;
  if (typeof entry.name !== 'string' || typeof entry.value !== 'string') return undefined;

  const name = entry.name.trim().toLowerCase();
  const value = entry.value.trim();
  if (!/^[a-z0-9_]{1,64}$/.test(name) || value.length === 0 || value.length > 300) {
    return undefined;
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
        { name: 'expiry_date', value: '2026-11-01', confidence: 0.96 },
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
