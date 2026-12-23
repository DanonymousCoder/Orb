import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { STAFF_SESSION_COOKIE, type StaffUser } from '@orb/shared';
import { buildApp } from '../src/app.js';
import {
  signSession,
  verifySession,
  timingSafeEqualString,
  buildSessionCookieHeader,
  buildClearCookieHeader,
} from '../src/auth/session.js';
import { resetRateLimits } from '../src/auth/rate-limit.js';
import { seedTestApplications } from '../src/routes/applications.js';
import { SAMPLE_APPLICATIONS } from './fixtures/applicants.js';
import { acceptNotice } from './helpers/consent.js';

describe('Auth & Session Security', () => {
  const app = buildApp();
  afterAll(() => app.close());
  beforeAll(() => {
    seedTestApplications(SAMPLE_APPLICATIONS);
  });
  beforeEach(() => {
    resetRateLimits();
  });

  const testUser: StaffUser = {
    id: 'staff:adebayo',
    name: 'Adebayo Ogundipe',
    email: 'adebayo.ogundipe@wheelers.ng',
    role: 'Compliance Officer',
  };

  describe('Timing-Safe String Comparison', () => {
    it('accurately identifies equal and unequal strings in constant time', () => {
      expect(timingSafeEqualString('password123', 'password123')).toBe(true);
      expect(timingSafeEqualString('password123', 'password124')).toBe(false);
      expect(timingSafeEqualString('short', 'much-longer-string')).toBe(false);
      expect(timingSafeEqualString('', '')).toBe(true);
      expect(timingSafeEqualString('a', '')).toBe(false);
    });
  });

  describe('Session Signing & Verification', () => {
    it('signs and verifies session correctly with HMAC-SHA256', () => {
      const token = signSession(testUser);
      expect(typeof token).toBe('string');
      expect(token).toContain('.');

      const verified = verifySession(token);
      expect(verified).not.toBeNull();
      expect(verified?.email).toBe(testUser.email);
      expect(verified?.name).toBe(testUser.name);
    });

    it('rejects forged and tampered session tokens', () => {
      const validToken = signSession(testUser);
      const [payload, sig] = validToken.split('.');

      // 1. Altered payload with original signature
      const forgedPayload = Buffer.from(
        JSON.stringify({ ...testUser, name: 'Impostor Admin', role: 'SuperAdmin' }),
        'utf8',
      ).toString('base64url');
      const forgedToken = `${forgedPayload}.${sig}`;
      expect(verifySession(forgedToken)).toBeNull();

      // 2. Garbage signature
      const badSigToken = `${payload}.invalid-signature-1234567890`;
      expect(verifySession(badSigToken)).toBeNull();

      // 3. Signed with a different secret
      const attackerSecret = 'some-other-secret-key-that-is-not-the-app-secret';
      const attackerSigned = signSession(testUser, attackerSecret);
      expect(verifySession(attackerSigned)).toBeNull();

      // 4. Malformed strings
      expect(verifySession('')).toBeNull();
      expect(verifySession('not-a-token')).toBeNull();
      expect(verifySession('a.b.c')).toBeNull();
    });
  });

  describe('Session Cookie Attributes', () => {
    it('sets HttpOnly, Max-Age, Expires, and SameSite=Lax in development', () => {
      const origEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      try {
        const header = buildSessionCookieHeader('test-token', 3600);
        expect(header).toContain('HttpOnly');
        expect(header).toContain('Max-Age=3600');
        expect(header).toContain('Expires=');
        expect(header).toContain('SameSite=Lax');
        expect(header).not.toContain('Secure');
      } finally {
        process.env.NODE_ENV = origEnv;
      }
    });

    it('sets HttpOnly, Max-Age, Expires, SameSite=Lax, and Secure in production', () => {
      const origEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        const header = buildSessionCookieHeader('test-token', 3600);
        expect(header).toContain('HttpOnly');
        expect(header).toContain('Max-Age=3600');
        expect(header).toContain('Expires=');
        expect(header).toContain('SameSite=Lax');
        expect(header).toContain('Secure');
      } finally {
        process.env.NODE_ENV = origEnv;
      }
    });

    it('buildClearCookieHeader clears the cookie with Max-Age=0', () => {
      const clearHeader = buildClearCookieHeader();
      expect(clearHeader).toContain('Max-Age=0');
      expect(clearHeader).toContain('HttpOnly');
    });
  });

  describe('Route Protection & 401 Unauthorized for Staff Routes', () => {
    it('returns 401 on GET /applications without session', async () => {
      const res = await app.inject({ method: 'GET', url: '/applications' });
      expect(res.statusCode).toBe(401);
      expect(res.json().message).toContain('Valid staff session required');
    });

    it('returns 401 on GET /applications with forged cookie', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/applications',
        headers: { cookie: `${STAFF_SESSION_COOKIE}=tampered.token` },
      });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 on GET /applications/:id (by ID) without session', async () => {
      const res = await app.inject({ method: 'GET', url: '/applications/app-001' });
      expect(res.statusCode).toBe(401);
      expect(res.json().message).toContain('Valid staff session required');
    });

    it('returns 401 on GET /applications/:id (by token) without session', async () => {
      const res = await app.inject({ method: 'GET', url: '/applications/tok_adaeze_okafor_001' });
      expect(res.statusCode).toBe(401);
      expect(res.json().message).toContain('Valid staff session required');
    });

    it('returns 401 on GET /review/applications without session', async () => {
      const res = await app.inject({ method: 'GET', url: '/review/applications' });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 on GET /review/applications/:id without session', async () => {
      const res = await app.inject({ method: 'GET', url: '/review/applications/app-001' });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 on POST /applications/:id/decision without session', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/applications/app-001/decision',
        payload: { decision: 'cleared', note: 'Unauthenticated attempt' },
      });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 on POST /applications/:id/review-opened without session', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/applications/app-001/review-opened',
        payload: {},
      });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 on POST /review/applications/:id/open without session', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/review/applications/app-001/open',
        payload: {},
      });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 on POST /review/applications/:id/decision without session', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/review/applications/app-001/decision',
        payload: { decision: 'cleared' },
      });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 on GET /auth/me without session', async () => {
      const res = await app.inject({ method: 'GET', url: '/auth/me' });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 on POST /applications without session', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/applications',
        payload: {
          businessId: 'wheelers',
          fullName: 'Unauthorized Staff Attempt',
          phoneNumber: '+2348011223344',
        },
      });
      expect(res.statusCode).toBe(401);
      expect(res.json().message).toContain('Valid staff session required');
    });

    it('allows POST /applications with valid session and creates a 24-byte base64url token', async () => {
      const token = signSession(testUser);
      const res = await app.inject({
        method: 'POST',
        url: '/applications',
        headers: {
          authorization: `Bearer ${token}`,
        },
        payload: {
          businessId: 'wheelers',
          fullName: 'Invited Driver',
          phoneNumber: '+2348099887766',
        },
      });
      expect(res.statusCode).toBe(201);
      const appData = res.json();
      expect(appData.id).toBeDefined();
      expect(appData.token).toBeDefined();
      // Token must start with tok_ followed by base64url(24 bytes) = 32 chars
      expect(appData.token).toMatch(/^tok_[A-Za-z0-9_-]{32}$/);
    });
  });

  describe('Applicant Routes Token Enforcement & 401/410/409', () => {
    it('rejects POST /applications/:id/documents when called with application ID instead of token', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/applications/app-001/documents',
        payload: {
          type: 'drivers_licence',
          fileName: 'licence.jpg',
          mimeType: 'image/jpeg',
          contentBase64: Buffer.from('data').toString('base64'),
        },
      });
      expect(res.statusCode).toBe(401);
    });

    it('rejects POST /applications/:id/submit when called with application ID instead of token', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/applications/app-001/submit',
      });
      expect(res.statusCode).toBe(401);
    });

    it('rejects POST /applications/:id/documents when called with unknown token', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/applications/tok_completely_unknown/documents',
        payload: {
          type: 'drivers_licence',
          fileName: 'licence.jpg',
          mimeType: 'image/jpeg',
        },
      });
      expect(res.statusCode).toBe(401);
    });

    it('rejects POST /applications/:id/documents when called with expired token', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/applications/tok_expired_sample_007/documents',
        payload: {
          type: 'drivers_licence',
          fileName: 'licence.jpg',
          mimeType: 'image/jpeg',
        },
      });
      expect(res.statusCode).toBe(410);
    });

    it('rejects POST /applications/:id/documents when application already submitted', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/applications/tok_adaeze_okafor_001/documents',
        payload: {
          type: 'drivers_licence',
          fileName: 'licence.jpg',
          mimeType: 'image/jpeg',
        },
      });
      expect(res.statusCode).toBe(409);
    });
  });

  describe('GET /apply/validate/:token Validation', () => {
    it('returns 404 for an unknown token', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/apply/validate/tok_unknown_nonexistent',
      });
      expect(res.statusCode).toBe(404);
      expect(res.json().message).toContain('invalid or does not exist');
    });

    it('returns 410 for an expired token', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/apply/validate/tok_expired_sample_007',
      });
      expect(res.statusCode).toBe(410);
      expect(res.json().message).toContain('expired');
    });

    it('returns 409 for an already-submitted token', async () => {
      // tok_adaeze_okafor_001 has status: 'cleared'
      const res = await app.inject({
        method: 'GET',
        url: '/apply/validate/tok_adaeze_okafor_001',
      });
      expect(res.statusCode).toBe(409);
      expect(res.json().message).toContain('already been submitted');
    });

    it('returns 200 for a valid unsubmitted draft token', async () => {
      // tok_emeka_nwosu_006 has status: 'draft'
      const res = await app.inject({
        method: 'GET',
        url: '/apply/validate/tok_emeka_nwosu_006',
      });
      expect(res.statusCode).toBe(200);
      const json = res.json();
      expect(json.valid).toBe(true);
      expect(json.applicationId).toBe('app-006');
      expect(json.status).toBe('draft');
      expect(json.applicant.fullName).toBe('Emeka Nwosu');
    });
  });

  describe('Reviewer Attribution & Metrics', () => {
    beforeAll(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-10-20T10:00:00.000Z'));
    });

    afterAll(() => {
      vi.useRealTimers();
    });

    it('takes reviewer name strictly from verified session and never from request body', async () => {
      const verifiedStaff: StaffUser = {
        id: 'staff:adebayo',
        name: 'Adebayo Ogundipe',
        email: 'adebayo.ogundipe@wheelers.ng',
        role: 'Senior Reviewer',
      };
      const validToken = signSession(verifiedStaff);

      // 1. Create a draft application (staff-only)
      const createRes = await app.inject({
        method: 'POST',
        url: '/applications',
        headers: {
          authorization: `Bearer ${validToken}`,
        },
        payload: {
          businessId: 'wheelers',
          fullName: 'Security Test Driver',
          phoneNumber: '+2348011223344',
        },
      });
      expect(createRes.statusCode).toBe(201);
      const createdApp = createRes.json();
      await acceptNotice(app, createdApp.token);

      // Submit the application at 10:00:00 using the applicant token
      await app.inject({
        method: 'POST',
        url: `/applications/${createdApp.token}/documents`,
        payload: {
          type: 'drivers_licence',
          fileName: 'licence.jpg',
          mimeType: 'image/jpeg',
          perceptualHash: '1234567890abcdef',
        },
      });
      await app.inject({
        method: 'POST',
        url: `/applications/${createdApp.token}/documents`,
        payload: {
          type: 'hackney_permit',
          fileName: 'hackney.jpg',
          mimeType: 'image/jpeg',
          perceptualHash: 'abcdef1234567890',
        },
      });
      await app.inject({
        method: 'POST',
        url: `/applications/${createdApp.token}/documents`,
        payload: {
          type: 'vio_certificate',
          fileName: 'vio.jpg',
          mimeType: 'image/jpeg',
          perceptualHash: 'fedcba0987654321',
        },
      });

      const submitRes = await app.inject({
        method: 'POST',
        url: `/applications/${createdApp.token}/submit`,
      });
      expect(submitRes.statusCode).toBe(200);

      // Advance time to 10:10:00 (10 minutes after submission)
      vi.setSystemTime(new Date('2026-10-20T10:10:00.000Z'));

      // 2. Reviewer opens application detail page -> triggers REVIEW_OPENED
      const openRes1 = await app.inject({
        method: 'POST',
        url: `/applications/${createdApp.id}/review-opened`,
        headers: {
          authorization: `Bearer ${validToken}`,
        },
      });
      expect(openRes1.statusCode).toBe(200);
      const appAfterOpen = openRes1.json().application;
      const reviewOpenedEvents = appAfterOpen.auditLog.filter(
        (e: { type: string }) => e.type === 'REVIEW_OPENED',
      );
      expect(reviewOpenedEvents.length).toBe(1);
      expect(reviewOpenedEvents[0].actor).toBe('Adebayo Ogundipe');

      // Subsequent opens should not duplicate the REVIEW_OPENED event
      const openRes2 = await app.inject({
        method: 'POST',
        url: `/applications/${createdApp.id}/review-opened`,
        headers: {
          authorization: `Bearer ${validToken}`,
        },
      });
      expect(openRes2.statusCode).toBe(200);
      const appAfterSecondOpen = openRes2.json().application;
      expect(
        appAfterSecondOpen.auditLog.filter((e: { type: string }) => e.type === 'REVIEW_OPENED').length,
      ).toBe(1);

      // Advance time to 10:14:30 (4.5 minutes after opening review, 14.5 minutes after submission)
      vi.setSystemTime(new Date('2026-10-20T10:14:30.000Z'));

      // 3. Submit decision with untrusted name in request body
      const decisionRes = await app.inject({
        method: 'POST',
        url: `/applications/${createdApp.id}/decision`,
        headers: {
          authorization: `Bearer ${validToken}`,
        },
        payload: {
          decision: 'cleared',
          note: 'Approved driver documents',
          staffId: 'Spoofed Reviewer Name', // Must be ignored
        },
      });

      expect(decisionRes.statusCode).toBe(200);
      const finalApp = decisionRes.json().application;

      // Reviewer name must come from verified session, NEVER from request body
      expect(finalApp.reviewedBy).toBe('Adebayo Ogundipe');
      expect(finalApp.reviewedBy).not.toBe('Spoofed Reviewer Name');

      // reviewerMinutes: from REVIEW_OPENED (10:10:00) to DECISION (10:14:30) = 4.5 minutes
      expect(finalApp.reviewerMinutes).toBe(4.5);

      // turnaroundMinutes: from APPLICATION_SUBMITTED (10:00:00) to DECISION (10:14:30) = 14.5 minutes
      expect(finalApp.turnaroundMinutes).toBe(14.5);

      const decisionAudit = finalApp.auditLog.find(
        (e: { type: string }) => e.type === 'STAFF_DECISION_RECORDED',
      );
      expect(decisionAudit).toBeDefined();
      expect(decisionAudit.actor).toBe('Adebayo Ogundipe');
      expect(decisionAudit.detail.reviewerMinutes).toBe(4.5);
      expect(decisionAudit.detail.turnaroundMinutes).toBe(14.5);
    });
  });

  describe('Environment Variable Credentials Verification', () => {
    it('authenticates with env credentials and sets signed cookie', async () => {
      // Set test env credentials
      process.env.STAFF_EMAIL = 'adebayo.ogundipe@wheelers.ng';
      process.env.STAFF_PASSWORD = 'test-secret-env-password-2026';
      process.env.STAFF_NAME = 'Adebayo Ogundipe';

      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'adebayo.ogundipe@wheelers.ng',
          password: 'test-secret-env-password-2026',
        },
      });

      expect(res.statusCode).toBe(200);
      const json = res.json();
      expect(json.success).toBe(true);
      expect(json.user.email).toBe('adebayo.ogundipe@wheelers.ng');
      expect(json.token).toBeDefined();
      expect(res.headers['set-cookie']).toBeDefined();

      // Test bad password returns 401
      const badRes = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'adebayo.ogundipe@wheelers.ng',
          password: 'wrong-password',
        },
      });
      expect(badRes.statusCode).toBe(401);
    });
  });

  describe('Rate Limiting on /auth/login and Applicant Routes', () => {
    it('enforces rate limit on POST /auth/login (max 10 requests)', async () => {
      resetRateLimits();
      const ip = '192.168.1.100';

      // 10 requests succeed / return 401 (not rate limited)
      for (let i = 0; i < 10; i++) {
        const res = await app.inject({
          method: 'POST',
          url: '/auth/login',
          headers: { 'x-forwarded-for': ip },
          payload: { email: 'bad@wheelers.ng', password: 'wrong' },
        });
        expect(res.statusCode).toBe(401);
      }

      // 11th request hits 429
      const rateLimitedRes = await app.inject({
        method: 'POST',
        url: '/auth/login',
        headers: { 'x-forwarded-for': ip },
        payload: { email: 'bad@wheelers.ng', password: 'wrong' },
      });
      expect(rateLimitedRes.statusCode).toBe(429);
      expect(rateLimitedRes.json().message).toContain('Too many login attempts');
      expect(rateLimitedRes.headers['retry-after']).toBeDefined();
    });

    it('enforces rate limit on GET /apply/validate/:token (max 60 requests)', async () => {
      resetRateLimits();
      const ip = '192.168.1.101';

      for (let i = 0; i < 60; i++) {
        const res = await app.inject({
          method: 'GET',
          url: '/apply/validate/tok_emeka_nwosu_006',
          headers: { 'x-forwarded-for': ip },
        });
        expect(res.statusCode).toBe(200);
      }

      const rateLimited = await app.inject({
        method: 'GET',
        url: '/apply/validate/tok_emeka_nwosu_006',
        headers: { 'x-forwarded-for': ip },
      });
      expect(rateLimited.statusCode).toBe(429);
      expect(rateLimited.json().message).toContain('Too many verification requests');
    });

    it('enforces rate limit on POST /applications/:token/documents (max 30 requests)', async () => {
      resetRateLimits();
      const ip = '192.168.1.102';

      for (let i = 0; i < 30; i++) {
        const res = await app.inject({
          method: 'POST',
          url: '/applications/tok_emeka_nwosu_006/documents',
          headers: { 'x-forwarded-for': ip },
          payload: {
            type: 'drivers_licence',
            fileName: 'licence.jpg',
            mimeType: 'image/jpeg',
          },
        });
        expect(res.statusCode).toBe(200);
      }

      const rateLimited = await app.inject({
        method: 'POST',
        url: '/applications/tok_emeka_nwosu_006/documents',
        headers: { 'x-forwarded-for': ip },
        payload: {
          type: 'drivers_licence',
          fileName: 'licence.jpg',
          mimeType: 'image/jpeg',
        },
      });
      expect(rateLimited.statusCode).toBe(429);
      expect(rateLimited.json().message).toContain('Too many document uploads');
    });

    it('enforces rate limit on POST /applications/:token/submit (max 15 requests)', async () => {
      resetRateLimits();
      const ip = '192.168.1.103';

      for (let i = 0; i < 15; i++) {
        const res = await app.inject({
          method: 'POST',
          url: '/applications/tok_emeka_nwosu_006/submit',
          headers: { 'x-forwarded-for': ip },
        });
        // Returns 200 or 400 (missing docs etc), but NOT 429
        expect(res.statusCode).not.toBe(429);
      }

      const rateLimited = await app.inject({
        method: 'POST',
        url: '/applications/tok_emeka_nwosu_006/submit',
        headers: { 'x-forwarded-for': ip },
      });
      expect(rateLimited.statusCode).toBe(429);
      expect(rateLimited.json().message).toContain('Too many submission requests');
    });

    it('ensures two different forwarded IPs do not share a rate limit behind proxy', async () => {
      resetRateLimits();
      const ip1 = '203.0.113.195';
      const ip2 = '198.51.100.42';

      // IP1 exhausts its 10 attempts
      for (let i = 0; i < 10; i++) {
        const res = await app.inject({
          method: 'POST',
          url: '/auth/login',
          headers: { 'x-forwarded-for': ip1 },
          payload: { email: 'bad@wheelers.ng', password: 'wrong' },
        });
        expect(res.statusCode).toBe(401);
      }

      // IP1 is now rate limited (11th request returns 429)
      const ip1Blocked = await app.inject({
        method: 'POST',
        url: '/auth/login',
        headers: { 'x-forwarded-for': ip1 },
        payload: { email: 'bad@wheelers.ng', password: 'wrong' },
      });
      expect(ip1Blocked.statusCode).toBe(429);

      // IP2 sends a request: should NOT be blocked by IP1's exhaustion (returns 401, not 429)
      const ip2Allowed = await app.inject({
        method: 'POST',
        url: '/auth/login',
        headers: { 'x-forwarded-for': ip2 },
        payload: { email: 'bad@wheelers.ng', password: 'wrong' },
      });
      expect(ip2Allowed.statusCode).toBe(401);
      expect(ip2Allowed.statusCode).not.toBe(429);
    });

    it('respects rate limits configured by environment variables', async () => {
      resetRateLimits();
      const ip = '192.168.2.50';
      const origEnv = process.env.RATE_LIMIT_LOGIN_MAX;
      process.env.RATE_LIMIT_LOGIN_MAX = '3';

      try {
        // First 3 requests succeed (401 credentials fail, but not rate limited)
        for (let i = 0; i < 3; i++) {
          const res = await app.inject({
            method: 'POST',
            url: '/auth/login',
            headers: { 'x-forwarded-for': ip },
            payload: { email: 'bad@wheelers.ng', password: 'wrong' },
          });
          expect(res.statusCode).toBe(401);
        }

        // 4th request exceeds the configured limit of 3
        const resBlocked = await app.inject({
          method: 'POST',
          url: '/auth/login',
          headers: { 'x-forwarded-for': ip },
          payload: { email: 'bad@wheelers.ng', password: 'wrong' },
        });
        expect(resBlocked.statusCode).toBe(429);
      } finally {
        if (origEnv !== undefined) {
          process.env.RATE_LIMIT_LOGIN_MAX = origEnv;
        } else {
          delete process.env.RATE_LIMIT_LOGIN_MAX;
        }
      }
    });
  });

  describe('POST /admin/reset-data security', () => {
    const validStaff: StaffUser = {
      id: 'staff:reset-tester',
      name: 'Reset Tester',
      email: 'tester@wheelers.ng',
      role: 'admin',
    };
    const validToken = signSession(validStaff);
    const origEnableReset = process.env.ENABLE_RESET;

    afterEach(() => {
      if (origEnableReset !== undefined) {
        process.env.ENABLE_RESET = origEnableReset;
      } else {
        delete process.env.ENABLE_RESET;
      }
    });

    it('returns 404 when ENABLE_RESET is not set or false, even with valid staff token', async () => {
      delete process.env.ENABLE_RESET;
      const res1 = await app.inject({
        method: 'POST',
        url: '/admin/reset-data',
        headers: { authorization: `Bearer ${validToken}` },
      });
      expect(res1.statusCode).toBe(404);

      process.env.ENABLE_RESET = 'false';
      const res2 = await app.inject({
        method: 'POST',
        url: '/admin/reset-data',
        headers: { authorization: `Bearer ${validToken}` },
      });
      expect(res2.statusCode).toBe(404);
    });

    it('returns 404 when ENABLE_RESET=true but no staff session is provided', async () => {
      process.env.ENABLE_RESET = 'true';
      const res = await app.inject({
        method: 'POST',
        url: '/admin/reset-data',
      });
      expect(res.statusCode).toBe(404);
    });

    it('returns 404 when ENABLE_RESET=true with an invalid staff token', async () => {
      process.env.ENABLE_RESET = 'true';
      const res = await app.inject({
        method: 'POST',
        url: '/admin/reset-data',
        headers: { authorization: 'Bearer invalid.fake.token' },
      });
      expect(res.statusCode).toBe(404);
    });

    it('returns 200 when ENABLE_RESET=true and valid staff session is present', async () => {
      process.env.ENABLE_RESET = 'true';
      const res = await app.inject({
        method: 'POST',
        url: '/admin/reset-data',
        headers: { authorization: `Bearer ${validToken}` },
      });
      expect(res.statusCode).toBe(200);
      const data = res.json();
      expect(data.success).toBe(true);
      expect(data.message).toContain('Reset complete');
    });
  });
});
