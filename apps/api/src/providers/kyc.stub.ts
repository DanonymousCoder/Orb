import type { KycProvider, KycRecord } from './kyc.interface.js';
import { createLiveKycProvider } from './kyc.live.js';

export class StubKycProvider implements KycProvider {
  public readonly name = 'OrbStubKycAdapter';
  public readonly mode = 'stub' as const;

  async verifyLicence(licenceNumber: string, _dob?: string): Promise<KycRecord> {
    const cleanId = licenceNumber.trim().toUpperCase();

    // Deterministic stub responses based on licence prefix or standard mock IDs
    if (cleanId.includes('EXPIRED')) {
      return {
        matched: true,
        fullName: 'Musa Bello',
        idNumber: licenceNumber,
        status: 'expired',
        issuedAt: '2021-09-15',
        expiresAt: '2026-09-14',
        metadata: {
          issuingState: 'Kano',
          licenceClass: 'E',
          fixtureNotice: '[FIXTURE_DATA] Stub FRSC Registry Record',
        },
      };
    }

    if (cleanId.includes('SUSPENDED') || cleanId.includes('REVOKED')) {
      return {
        matched: true,
        fullName: 'Suspended Driver',
        idNumber: licenceNumber,
        status: 'suspended',
        metadata: { fixtureNotice: '[FIXTURE_DATA] Stub FRSC Suspended Record' },
      };
    }

    if (cleanId.includes('NOTFOUND')) {
      return {
        matched: false,
        status: 'not_found',
        metadata: { fixtureNotice: '[FIXTURE_DATA] Not Found Record' },
      };
    }

    // Default valid fixture driver
    return {
      matched: true,
      fullName: 'Adaeze Okafor',
      idNumber: licenceNumber,
      status: 'active',
      issuedAt: '2024-01-10',
      expiresAt: '2028-01-09',
      metadata: {
        issuingState: 'Lagos',
        licenceClass: 'C',
        fixtureNotice: '[FIXTURE_DATA] Stub FRSC Driver Licence Match',
      },
    };
  }

  async lookupPlate(plateNumber: string): Promise<KycRecord> {
    const cleanPlate = plateNumber.toUpperCase().replace(/[\s\-_]/g, '');

    if (cleanPlate.includes('UNKNOWN')) {
      return {
        matched: false,
        status: 'not_found',
        metadata: { fixtureNotice: '[FIXTURE_DATA] Unknown Plate Record' },
      };
    }

    return {
      matched: true,
      idNumber: plateNumber,
      status: 'active',
      fullName: 'Adaeze Okafor',
      expiresAt: '2027-06-30',
      metadata: {
        registeredMake: 'Toyota',
        registeredModel: 'Corolla',
        state: 'Lagos',
        fixtureNotice: '[FIXTURE_DATA] Stub State Motor Vehicle Admin Record',
      },
    };
  }

  async lookupVin(vin: string): Promise<KycRecord> {
    return {
      matched: true,
      idNumber: vin,
      status: 'active',
      metadata: {
        make: 'Toyota',
        year: '2020',
        bodyType: 'Sedan',
        fixtureNotice: '[FIXTURE_DATA] Stub National Vehicle Identification System',
      },
    };
  }
}

export function getKycProvider(): KycProvider {
  const mode = process.env.KYC_MODE || 'stub';
  if (mode === 'live') {
    return createLiveKycProvider();
  }
  if (mode !== 'stub') {
    throw new Error(`Unknown KYC_MODE "${mode}". Expected "stub" or "live".`);
  }
  return new StubKycProvider();
}
