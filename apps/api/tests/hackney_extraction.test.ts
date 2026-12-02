import * as dotenv from 'dotenv';
import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GenerateContentResponse } from '@google/genai';
import {
  extractFields,
  normalizeDateValue,
  normalizeFieldName,
  type VisionModelClient,
} from '../src/extraction/gemini.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootEnvPath = path.resolve(__dirname, '../../../.env');
dotenv.config({ path: rootEnvPath });

describe('Hackney Permit Field Extraction & Normalization', () => {
  it('normalizes field aliases specifically for hackney permits', () => {
    expect(normalizeFieldName('registration_number', 'hackney_permit')).toBe('plate_number');
    expect(normalizeFieldName('reg_number', 'hackney_permit')).toBe('plate_number');
    expect(normalizeFieldName('vehicle_reg', 'hackney_permit')).toBe('plate_number');
    expect(normalizeFieldName('plate_no', 'hackney_permit')).toBe('plate_number');
    expect(normalizeFieldName('expiration_date', 'hackney_permit')).toBe('expiry_date');
    expect(normalizeFieldName('valid_until', 'hackney_permit')).toBe('expiry_date');
    expect(normalizeFieldName('pin', 'hackney_permit')).toBe('permit_number');
    expect(normalizeFieldName('file_number', 'hackney_permit')).toBe('permit_number');
    expect(normalizeFieldName('owner_name', 'hackney_permit')).toBe('issued_to');
    expect(normalizeFieldName("owners_name", 'hackney_permit')).toBe('issued_to');
  });

  it('normalizes various date formats to YYYY-MM-DD', () => {
    expect(normalizeDateValue('17/12/2025')).toBe('2025-12-17');
    expect(normalizeDateValue('19/07/2023')).toBe('2023-07-19');
    expect(normalizeDateValue('05-08-2024')).toBe('2024-08-05');
    expect(normalizeDateValue('17 Dec 2025')).toBe('2025-12-17');
    expect(normalizeDateValue('DEC 2025')).toBe('2025-12-31');
    expect(normalizeDateValue('JUL 2023')).toBe('2023-07-31');
    expect(normalizeDateValue('2025-12-17')).toBe('2025-12-17');
  });

  it('extracts plate_number and expiry_date with alias and date normalization', async () => {
    const mockClient: VisionModelClient = {
      models: {
        async generateContent() {
          return {
            text: JSON.stringify({
              fields: [
                { name: 'registration_number', value: 'abc 123 xy', confidence: 0.98 },
                { name: 'expiration_date', value: '17/12/2025', confidence: 0.95 },
                { name: 'pin', value: '100000000000000001', confidence: 0.94 },
                { name: 'owner_name', value: 'TEST OWNER', confidence: 0.97 },
              ],
            }),
          } as GenerateContentResponse;
        },
      },
    };

    const fields = await extractFields(Buffer.from('fake-image'), 'hackney_permit', {
      mode: 'live',
      client: mockClient,
    });

    const plate = fields.find((f) => f.name === 'plate_number');
    const expiry = fields.find((f) => f.name === 'expiry_date');
    const permit = fields.find((f) => f.name === 'permit_number');
    const owner = fields.find((f) => f.name === 'issued_to');

    expect(plate).toBeDefined();
    expect(plate?.value).toBe('ABC123XY');

    expect(expiry).toBeDefined();
    expect(expiry?.value).toBe('2025-12-17');

    expect(permit).toBeDefined();
    expect(permit?.value).toBe('100000000000000001');

    expect(owner).toBeDefined();
    expect(owner?.value).toBe('TEST OWNER');
  });

  // Optional check against a real model, using a document that stays on the developer's machine
  const apiKey = process.env.GEMINI_API_KEY;
  const samplePath = process.env.HACKNEY_SAMPLE_PATH;
  const canRunLive = Boolean(apiKey && samplePath && fs.existsSync(samplePath));

  it.skipIf(!canRunLive)(
    'reads a plate and an expiry date from a local sample with Gemini',
    async () => {
      const fields = await extractFields(fs.readFileSync(samplePath!), 'hackney_permit', {
        mode: 'live',
        apiKey,
      });

      expect(fields.find((f) => f.name === 'plate_number')?.value).toMatch(/^[A-Z0-9-]{6,10}$/);
      expect(fields.find((f) => f.name === 'expiry_date')?.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    },
    30000,
  );
});
