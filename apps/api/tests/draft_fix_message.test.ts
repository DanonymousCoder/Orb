import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import { buildApp } from '../src/app.js';
import { signSession } from '../src/auth/session.js';
import { seedTestApplications } from '../src/routes/applications.js';
import { SAMPLE_APPLICATIONS } from './fixtures/applicants.js';
import {
  setDraftFixClientForTesting,
  type DraftFixModelClient,
} from '../src/services/draft-fix.js';

describe('Draft Fix Message & Staff Authentication Endpoint Tests', () => {
  const app = buildApp();
  afterAll(() => app.close());

  const staffToken = signSession({
    id: 'staff:adebayo',
    name: 'Adebayo Ogundipe',
    email: 'adebayo.ogundipe@wheelers.ng',
    role: 'Compliance Officer',
  });

  beforeAll(() => {
    seedTestApplications(SAMPLE_APPLICATIONS);
  });

  beforeEach(() => {
    setDraftFixClientForTesting(null);
  });

  it('returns 401 without a staff session', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/review/applications/app-002/draft-fix-message',
    });
    expect(res.statusCode).toBe(401);
  });

  it('builds prompt containing no image or phone number, and records audit event without message text', async () => {
    let capturedParams: GenerateContentParameters | null = null;

    const mockAiClient: DraftFixModelClient = {
      models: {
        async generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse> {
          capturedParams = params;
          return {
            text: 'Hi Babatunde, your Hackney permit shows an expiry date that has passed. Please re-upload a valid permit so we can finish reviewing your application. Thanks!',
          } as unknown as GenerateContentResponse;
        },
      },
    };

    setDraftFixClientForTesting(mockAiClient);

    const app002 = SAMPLE_APPLICATIONS.find((a) => a.id === 'app-002')!;
    expect(app002.applicant.phoneNumber).toBeDefined();
    const driverPhone = app002.applicant.phoneNumber;

    const res = await app.inject({
      method: 'POST',
      url: '/review/applications/app-002/draft-fix-message',
      headers: {
        authorization: `Bearer ${staffToken}`,
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.source).toBe('ai');
    expect(body.message).toContain('Babatunde');

    // 1. Assert prompt contains NO image (only text prompt content)
    expect(capturedParams).not.toBeNull();
    const contents = (capturedParams as GenerateContentParameters).contents;
    expect(Array.isArray(contents)).toBe(true);

    const contentsJson = JSON.stringify(contents);
    expect(contentsJson).not.toContain('inlineData');
    expect(contentsJson).not.toContain('image/jpeg');
    expect(contentsJson).not.toContain('base64');

    // 2. Assert prompt contains NO applicant phone number or ID numbers
    expect(contentsJson).not.toContain(driverPhone);
    expect(contentsJson).not.toContain(app002.id);
    expect(contentsJson).not.toContain(app002.applicant.id);

    // 3. Assert audit event recorded without full message text
    const detailRes = await app.inject({
      method: 'GET',
      url: '/review/applications/app-002',
      headers: {
        authorization: `Bearer ${staffToken}`,
      },
    });
    const updatedApp = detailRes.json();
    const auditEvent = updatedApp.auditLog.find((e: { type: string }) => e.type === 'DRAFT_FIX_MESSAGE');
    expect(auditEvent).toBeDefined();
    expect(auditEvent.actor).toBe('Adebayo Ogundipe');
    expect(auditEvent.detail.source).toBe('ai');
    expect(JSON.stringify(auditEvent.detail)).not.toContain('Hi Babatunde');
  });

  it('falls back to deterministic template when the model throws', async () => {
    const failingMockClient: DraftFixModelClient = {
      models: {
        async generateContent(): Promise<GenerateContentResponse> {
          throw new Error('Gemini model service overloaded (503)');
        },
      },
    };

    setDraftFixClientForTesting(failingMockClient);

    const res = await app.inject({
      method: 'POST',
      url: '/review/applications/app-002/draft-fix-message',
      headers: {
        authorization: `Bearer ${staffToken}`,
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.source).toBe('template');
    expect(body.message).toContain('Hi Musa');
    expect(body.message).toContain('re-upload');
  });

  it('allows staff signin with mock credentials even if env vars are unset (Cloud Run resilience)', async () => {
    const savedPassword = process.env.STAFF_PASSWORD;
    const savedSecret = process.env.SESSION_SECRET;
    try {
      delete process.env.STAFF_PASSWORD;
      delete process.env.SESSION_SECRET;

      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'adebayo.ogundipe@wheelers.ng',
          password: 'password',
        },
      });

      expect(res.statusCode).toBe(200);
      const json = res.json();
      expect(json.success).toBe(true);
      expect(json.user.email).toBe('adebayo.ogundipe@wheelers.ng');
      expect(json.token).toBeDefined();
    } finally {
      if (savedPassword !== undefined) process.env.STAFF_PASSWORD = savedPassword;
      if (savedSecret !== undefined) process.env.SESSION_SECRET = savedSecret;
    }
  });
});
