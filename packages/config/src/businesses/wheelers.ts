import type { BusinessConfig } from '../schema.js';

export const wheelersConfig: BusinessConfig = {
  id: 'wheelers',
  name: 'Wheelers Logistics & Mobility',
  displayName: 'Wheelers',
  applicantLabel: 'drivers',
  description:
    'Commercial fleet vehicle and driver onboarding requiring full insurance and roadworthiness verification.',
  requiredDocuments: [
    {
      type: 'drivers_licence',
      label: "Driver's Licence",
      description: 'Valid Federal Republic of Nigeria driver licence card',
      required: true,
      fieldsToCheck: ['full_name', 'licence_number', 'expiry_date'],
    },
    {
      type: 'vehicle_papers',
      label: 'Vehicle Papers / Proof of Ownership',
      description: 'Official motor vehicle registration documents and roadworthiness cert',
      required: true,
      fieldsToCheck: ['plate_number', 'vin', 'expiry_date', 'registered_owner'],
    },
    {
      type: 'receipt',
      label: 'Vehicle Comprehensive Insurance Certificate',
      description: 'Valid third-party or comprehensive motor insurance policy document',
      required: true,
      fieldsToCheck: ['policy_number', 'insurance_provider', 'plate_number', 'expiry_date'],
    },
  ],
  rules: {
    expiryWarningWindowDays: 30,
    checkNameConsistency: true,
    checkPlateConsistency: true,
    checkExpiry: true,
    checkInsurance: true,
    detectReusedImage: true,
    maxPerceptualHammingDistance: 5,
  },
};
