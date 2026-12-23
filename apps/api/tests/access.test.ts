import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import { staffAccess, type Application, type StaffUser } from '@orb/shared';
import { buildApp } from '../src/app.js';
import { resetRateLimits } from '../src/auth/rate-limit.js';
import { signSession } from '../src/auth/session.js';
import { acceptNotice } from './helpers/consent.js';

const app = buildApp();
afterAll(() => app.close());
beforeEach(() => resetRateLimits());

const as = (role: string, extra: Partial<StaffUser> = {}) => ({
  authorization: `Bearer ${signSession({ id: 'staff:a', name: 'Access Tester', email: 'a@example.test', role, ...extra })}`,
});

const call = (
  method: 'GET' | 'POST',
  url: string,
  headers: Record<string, string>,
  payload?: object,
) => app.inject({ method, url, headers, payload });

async function create() {
  const res = await call('POST', '/applications', as('Reviewer'), {
    businessId: 'wheelers',
    fullName: 'Ada Obi',
    phoneNumber: '+2348000000000',
  });
  const created = res.json() as Application;
  await acceptNotice(app, created.token);
  return created;
}

describe('staff roles', () => {
  it('maps role names to access, keeping unlisted roles as reviewers', () => {
    expect(['Viewer', ' auditor ', 'Read-Only'].map(staffAccess)).toEqual(['read', 'read', 'read']);
    expect(['Admin', 'ADMINISTRATOR'].map(staffAccess)).toEqual(['admin', 'admin']);
    expect(['Compliance Officer', 'Reviewer', ''].map(staffAccess)).toEqual([
      'review',
      'review',
      'review',
    ]);
  });

  it('lets a viewer look without changing anything', async () => {
    const created = await create();
    const viewer = as('Viewer');
    expect((await call('GET', '/applications', viewer)).statusCode).toBe(200);
    expect((await call('GET', `/applications/${created.id}`, viewer)).statusCode).toBe(200);

    const writes = [
      '/applications',
      `/applications/${created.id}/decision`,
      `/review/applications/${created.id}/decision`,
      `/applications/${created.id}/renew-link`,
      `/applications/${created.id}/documents/any/fields`,
      `/applications/${created.id}/draft-fix-message`,
      `/review/applications/${created.id}/draft-fix-message`,
    ];
    for (const url of writes) {
      expect((await call('POST', url, viewer, {})).statusCode, url).toBe(403);
    }

    const opened = await call('POST', `/applications/${created.id}/review-opened`, viewer, {});
    expect(opened.statusCode).toBe(200);
    expect(opened.json().application.auditLog.map((e: { type: string }) => e.type)).not.toContain(
      'REVIEW_OPENED',
    );
  });

  it('keeps data wiping for administrators', async () => {
    process.env.ENABLE_RESET = 'true';
    try {
      expect((await call('POST', '/admin/reset-data', as('Reviewer'), {})).statusCode).toBe(404);
      expect((await call('POST', '/admin/reset-data', as('Admin'), {})).statusCode).toBe(200);
    } finally {
      delete process.env.ENABLE_RESET;
    }
  });
});

describe('sign-out', () => {
  it('ends that session everywhere and leaves others signed in', async () => {
    const first = as('Reviewer');
    const second = as('Reviewer');
    const cookie = { cookie: `orb_staff_session=${first.authorization.slice(7)}` };
    expect((await call('GET', '/auth/me', first)).statusCode).toBe(200);

    expect((await call('POST', '/auth/logout', cookie, {})).statusCode).toBe(200);

    expect((await call('GET', '/auth/me', first)).statusCode).toBe(401);
    expect((await call('GET', '/auth/me', cookie)).statusCode).toBe(401);
    expect((await call('GET', '/auth/me', second)).statusCode).toBe(200);
  });
});
