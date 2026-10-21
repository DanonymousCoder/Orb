import { describe, it, expect, afterEach } from 'vitest';
import {
  HttpKycProvider,
  KycConfigError,
  createLiveKycProvider,
} from '../src/providers/kyc.live.js';
import { getKycProvider } from '../src/providers/kyc.stub.js';

describe('live KYC provider', () => {
  const previous = {
    KYC_MODE: process.env.KYC_MODE,
    KYC_API_BASE_URL: process.env.KYC_API_BASE_URL,
    KYC_API_KEY: process.env.KYC_API_KEY,
  };

  afterEach(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('refuses to start live mode without a base URL and key', () => {
    delete process.env.KYC_API_BASE_URL;
    delete process.env.KYC_API_KEY;
    expect(() => createLiveKycProvider()).toThrow(KycConfigError);
  });

  it('posts the licence lookup with the bearer token and reads the record', async () => {
    const calls: { url: string; authorization?: string; body?: unknown }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      calls.push({
        url: String(input),
        authorization: new Headers(init?.headers).get('authorization') ?? undefined,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      return Response.json({
        data: {
          matched: true,
          status: 'active',
          fullName: 'Adaeze Okafor',
          idNumber: 'AAA1234567890',
        },
      });
    };

    const provider = new HttpKycProvider('https://kyc.example.com/v1', 'secret', fetchImpl);
    const record = await provider.verifyLicence('AAA1234567890', '1992-05-14');

    expect(record).toMatchObject({
      matched: true,
      status: 'active',
      fullName: 'Adaeze Okafor',
      idNumber: 'AAA1234567890',
    });
    expect(calls[0]).toEqual({
      url: 'https://kyc.example.com/v1/licences/verify',
      authorization: 'Bearer secret',
      body: { licenceNumber: 'AAA1234567890', dateOfBirth: '1992-05-14' },
    });
  });

  it('throws when the registry responds with an error status', async () => {
    const fetchImpl: typeof fetch = async () => new Response('nope', { status: 503 });
    const provider = new HttpKycProvider('https://kyc.example.com/v1', 'secret', fetchImpl);
    await expect(provider.lookupPlate('KJA-428AA')).rejects.toThrow(/503/);
  });

  it('selects the live adapter from KYC_MODE', () => {
    process.env.KYC_MODE = 'live';
    process.env.KYC_API_BASE_URL = 'https://kyc.example.com/v1/';
    process.env.KYC_API_KEY = 'secret';

    const provider = getKycProvider();
    expect(provider.mode).toBe('live');
    expect(provider.name).toBe('OrbHttpKycAdapter');
  });
});
