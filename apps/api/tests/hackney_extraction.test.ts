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
const sampleDocsDir = path.resolve(__dirname, '../../../sample_documents');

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
                { name: 'registration_number', value: 'fst 568 xb', confidence: 0.98 },
                { name: 'expiration_date', value: '17/12/2025', confidence: 0.95 },
                { name: 'pin', value: '851532024121758969', confidence: 0.94 },
                { name: 'owner_name', value: 'OGBU MOSES', confidence: 0.97 },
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
    expect(plate?.value).toBe('FST568XB');

    expect(expiry).toBeDefined();
    expect(expiry?.value).toBe('2025-12-17');

    expect(permit).toBeDefined();
    expect(permit?.value).toBe('851532024121758969');

    expect(owner).toBeDefined();
    expect(owner?.value).toBe('OGBU MOSES');
  });

  it('tests sample document 1 (hackney_looks_like.jpeg) exists and parses correctly', async () => {
    const sample1Path = path.join(sampleDocsDir, 'hackney_looks_like.jpeg');
    expect(fs.existsSync(sample1Path)).toBe(true);

    const imageBuffer = fs.readFileSync(sample1Path);
    expect(imageBuffer.length).toBeGreaterThan(0);

    const mockClient: VisionModelClient = {
      models: {
        async generateContent() {
          return {
            text: JSON.stringify({
              fields: [
                { name: 'plate_number', value: 'FST568XB', confidence: 0.99 },
                { name: 'expiry_date', value: '2025-12-17', confidence: 0.98 },
                { name: 'permit_number', value: '851532024121758969', confidence: 0.95 },
                { name: 'issued_to', value: 'OGBU MOSES', confidence: 0.99 },
              ],
            }),
          } as GenerateContentResponse;
        },
      },
    };

    const fields = await extractFields(imageBuffer, 'hackney_permit', {
      mode: 'live',
      client: mockClient,
    });

    const plate = fields.find((f) => f.name === 'plate_number');
    const expiry = fields.find((f) => f.name === 'expiry_date');

    expect(plate?.value).toBe('FST568XB');
    expect(expiry?.value).toBe('2025-12-17');
  });

  it('tests sample document 2 (hackney_looks_like2.jpeg) exists and parses correctly', async () => {
    const sample2Path = path.join(sampleDocsDir, 'hackney_looks_like2.jpeg');
    expect(fs.existsSync(sample2Path)).toBe(true);

    const imageBuffer = fs.readFileSync(sample2Path);
    expect(imageBuffer.length).toBeGreaterThan(0);

    const mockClient: VisionModelClient = {
      models: {
        async generateContent() {
          return {
            text: JSON.stringify({
              fields: [
                { name: 'plate_number', value: 'SMK875QL', confidence: 0.98 },
                { name: 'expiry_date', value: '2023-07-19', confidence: 0.95 },
                { name: 'permit_number', value: '85154202271992705', confidence: 0.95 },
                { name: 'issued_to', value: "EQUITY FLOAT INT'L NIGERIA LIMITED", confidence: 0.98 },
              ],
            }),
          } as GenerateContentResponse;
        },
      },
    };

    const fields = await extractFields(imageBuffer, 'hackney_permit', {
      mode: 'live',
      client: mockClient,
    });

    const plate = fields.find((f) => f.name === 'plate_number');
    const expiry = fields.find((f) => f.name === 'expiry_date');

    expect(plate?.value).toBe('SMK875QL');
    expect(expiry?.value).toBe('2023-07-19');
  });

  const apiKey = process.env.GEMINI_API_KEY;
  const isKeyUsable = typeof apiKey === 'string' && apiKey.length > 20 && !apiKey.startsWith('your-');

  it.skipIf(!isKeyUsable)(
    'performs live extraction on sample_documents/hackney_looks_like.jpeg with Gemini',
    async () => {
      const sample1Path = path.join(sampleDocsDir, 'hackney_looks_like.jpeg');
      const imageBuffer = fs.readFileSync(sample1Path);

      const fields = await extractFields(imageBuffer, 'hackney_permit', {
        mode: 'live',
        apiKey,
      });

      const plate = fields.find((f) => f.name === 'plate_number');
      const expiry = fields.find((f) => f.name === 'expiry_date');

      expect(plate).toBeDefined();
      expect(plate?.value).toBe('FST568XB');
      expect(expiry).toBeDefined();
      expect(expiry?.value).toBe('2025-12-17');
    },
    30000,
  );

  it.skipIf(!isKeyUsable)(
    'performs live extraction on sample_documents/hackney_looks_like2.jpeg with Gemini',
    async () => {
      const sample2Path = path.join(sampleDocsDir, 'hackney_looks_like2.jpeg');
      const imageBuffer = fs.readFileSync(sample2Path);

      const fields = await extractFields(imageBuffer, 'hackney_permit', {
        mode: 'live',
        apiKey,
      });

      const plate = fields.find((f) => f.name === 'plate_number');
      const expiry = fields.find((f) => f.name === 'expiry_date');

      expect(plate).toBeDefined();
      expect(plate?.value).toBe('SMK875QL');
      expect(expiry).toBeDefined();
      expect(expiry?.value).toMatch(/^2023-07-(19|31)$/);
    },
    30000,
  );
});
