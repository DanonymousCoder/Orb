import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/app.js';
import { signSession } from '../src/auth/session.js';
import { seedTestApplications, resetData } from '../src/routes/applications.js';
import { SAMPLE_APPLICATIONS } from './fixtures/applicants.js';

describe('apps/api GET /health and /applications queue initialization', () => {
  it('returns ok status and service information', async () => {
    const app = buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.status).toBe('ok');
    expect(body.service).toBe('orb-api');
    expect(body.apiMode).toBeDefined();
    await app.close();
  });

  it('starts with an empty queue at runtime with valid session', async () => {
    await resetData();
    const app = buildApp();
    const token = signSession({
      id: 'staff:adebayo',
      name: 'Adebayo Ogundipe',
      email: 'adebayo.ogundipe@wheelers.ng',
      role: 'Reviewer',
    });
    const response = await app.inject({
      method: 'GET',
      url: '/applications',
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.total).toBe(0);
    expect(body.applications).toEqual([]);
    await app.close();
  });

  it('retrieves sample applications when test fixtures are seeded', async () => {
    seedTestApplications(SAMPLE_APPLICATIONS);
    const app = buildApp();
    const token = signSession({
      id: 'staff:adebayo',
      name: 'Adebayo Ogundipe',
      email: 'adebayo.ogundipe@wheelers.ng',
      role: 'Reviewer',
    });
    const response = await app.inject({
      method: 'GET',
      url: '/applications',
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.total).toBeGreaterThanOrEqual(6);
    expect(body.applications.length).toBeGreaterThanOrEqual(6);
    expect(
      body.applications.map((a: { applicant: { fullName: string } }) => a.applicant.fullName),
    ).toContain('Adaeze Okafor');
    expect(
      body.applications.map((a: { applicant: { fullName: string } }) => a.applicant.fullName),
    ).toContain('Musa Bello');
    await app.close();
  });
});
