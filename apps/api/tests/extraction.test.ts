import { describe, it, expect } from 'vitest';
import type { GenerateContentResponse } from '@google/genai';
import {
  ExtractionError,
  extractFields,
  type VisionModelClient,
} from '../src/extraction/gemini.js';

function clientReturning(
  text: string | undefined,
  onCall?: (model: string) => void,
): VisionModelClient {
  return {
    models: {
      async generateContent(request) {
        onCall?.(request.model);
        return { text } as GenerateContentResponse;
      },
    },
  };
}

describe('extractFields', () => {
  it('returns the fixed stub fields and does not call a vision client', async () => {
    let called = false;
    const fields = await extractFields(Buffer.alloc(0), 'drivers_licence', {
      mode: 'stub',
      client: clientReturning('{}', () => {
        called = true;
      }),
    });

    expect(called).toBe(false);
    expect(fields.find((field) => field.name === 'full_name')?.value).toBe('Adaeze Okafor');
  });

  it('reads JSON fields from the vision model in live mode', async () => {
    const models: string[] = [];
    const fields = await extractFields(Buffer.from('image-bytes'), 'drivers_licence', {
      mode: 'live',
      apiKey: 'test-key',
      model: 'gemini-test',
      client: clientReturning(
        JSON.stringify({
          fields: [
            { name: 'full_name', value: 'Musa Bello', confidence: 0.91 },
            { name: 'licence_number', value: 'L-1', confidence: 1.4 },
          ],
        }),
        (model) => models.push(model),
      ),
    });

    expect(models).toEqual(['gemini-test']);
    expect(fields).toEqual([
      { name: 'full_name', value: 'Musa Bello', confidence: 0.91 },
      { name: 'licence_number', value: 'L-1', confidence: 1 },
    ]);
  });

  it('accepts a fenced JSON payload', async () => {
    const fields = await extractFields(Buffer.from('image-bytes'), 'receipt', {
      mode: 'live',
      client: clientReturning(
        '```json\n{"fields":[{"name":"policy_number","value":"POL-1","confidence":0.8}]}\n```',
      ),
    });

    expect(fields).toEqual([{ name: 'policy_number', value: 'POL-1', confidence: 0.8 }]);
  });

  it('refuses live extraction without an API key or an image', async () => {
    await expect(
      extractFields(Buffer.from('image-bytes'), 'drivers_licence', { mode: 'live', apiKey: '' }),
    ).rejects.toMatchObject({ code: 'config' });

    await expect(
      extractFields(Buffer.alloc(0), 'drivers_licence', {
        mode: 'live',
        client: clientReturning('{}'),
      }),
    ).rejects.toBeInstanceOf(ExtractionError);
  });

  it('retries when the model is busy and then reads the fields', async () => {
    let calls = 0;
    const client: VisionModelClient = {
      models: {
        async generateContent() {
          calls += 1;
          if (calls === 1) {
            throw Object.assign(new Error('high demand'), { status: 503 });
          }
          return {
            text: '{"fields":[{"name":"plate_number","value":"KJA-428AA","confidence":0.9}]}',
          } as GenerateContentResponse;
        },
      },
    };

    const fields = await extractFields(Buffer.from('image-bytes'), 'vio_certificate', {
      mode: 'live',
      client,
      retryDelayMs: 0,
    });

    expect(calls).toBe(2);
    expect(fields).toEqual([{ name: 'plate_number', value: 'KJA-428AA', confidence: 0.9 }]);
  });

  it('gives up after the last attempt and does not retry client errors', async () => {
    let busyCalls = 0;
    const busy: VisionModelClient = {
      models: {
        async generateContent() {
          busyCalls += 1;
          throw Object.assign(new Error('high demand'), { status: 503 });
        },
      },
    };
    await expect(
      extractFields(Buffer.from('image-bytes'), 'vio_certificate', {
        mode: 'live',
        client: busy,
        maxAttempts: 3,
        retryDelayMs: 0,
      }),
    ).rejects.toMatchObject({ code: 'provider' });
    expect(busyCalls).toBe(3);

    let badRequestCalls = 0;
    const badRequest: VisionModelClient = {
      models: {
        async generateContent() {
          badRequestCalls += 1;
          throw Object.assign(new Error('model not found'), { status: 404 });
        },
      },
    };
    await expect(
      extractFields(Buffer.from('image-bytes'), 'vio_certificate', {
        mode: 'live',
        client: badRequest,
        retryDelayMs: 0,
      }),
    ).rejects.toMatchObject({ code: 'provider' });
    expect(badRequestCalls).toBe(1);
  });

  it('reports a provider failure without forwarding the image', async () => {
    const client: VisionModelClient = {
      models: {
        async generateContent() {
          throw new Error('socket hang up with image bytes');
        },
      },
    };

    await expect(
      extractFields(Buffer.from('image-bytes'), 'national_id', { mode: 'live', client }),
    ).rejects.toMatchObject({
      code: 'provider',
      message: 'could not read, please retake',
    });
  });
});

describe('date wording', () => {
  it('reads ordinals and "Sept"', async () => {
    const { normalizeDateValue } = await import('../src/extraction/gemini.js');
    expect(normalizeDateValue('17th December 2027')).toBe('2027-12-17');
    expect(normalizeDateValue('Sept 2027')).toBe('2027-09-30');
    expect(normalizeDateValue('1st-Sept-2027')).toBe('2027-09-01');
  });
});
