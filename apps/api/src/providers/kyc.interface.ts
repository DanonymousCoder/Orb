export interface KycRecord {
  matched: boolean;
  fullName?: string;
  idNumber?: string;
  status: 'active' | 'expired' | 'suspended' | 'not_found';
  issuedAt?: string;
  expiresAt?: string;
  metadata?: Record<string, string>;
}

export interface KycProvider {
  name: string;
  mode: 'stub' | 'live';
  verifyLicence(licenceNumber: string, dob?: string): Promise<KycRecord>;
  lookupPlate(plateNumber: string): Promise<KycRecord>;
  lookupVin(vin: string): Promise<KycRecord>;
}
