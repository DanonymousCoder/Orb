import { GoogleGenAI } from '@google/genai';
import type { ExtractedField, DocumentType } from '@orb/shared';

// Initialize the official Google GenAI SDK with the API key from environment
const apiKey = process.env.GEMINI_API_KEY || '';
export const aiClient = new GoogleGenAI({ apiKey });

/**
 * Extracts structured fields from an uploaded document image.
 *
 * NOTE: The SDK is initialized and wired to GEMINI_API_KEY.
 * The production implementation will invoke the vision model (e.g. gemini-2.5-flash)
 * with structured JSON schema outputs. For this scaffolding phase, realistic
 * typed fields are returned with the live call left as a TODO.
 */
export async function extractFields(
  _imageBuffer: Buffer,
  documentType: DocumentType,
): Promise<ExtractedField[]> {
  // TODO: Implement live vision extraction call via official Google GenAI SDK:
  // const response = await aiClient.models.generateContent({
  //   model: 'gemini-2.5-flash',
  //   contents: [
  //     { inlineData: { mimeType: 'image/jpeg', data: imageBuffer.toString('base64') } },
  //     { text: `Extract all structured fields from this Nigerian ${documentType}` },
  //   ],
  // });

  // Stub extraction based on document type
  switch (documentType) {
    case 'drivers_licence':
      return [
        { name: 'full_name', value: 'Adaeze Okafor', confidence: 0.98 },
        { name: 'licence_number', value: 'AAA1234567890', confidence: 0.96 },
        { name: 'date_of_birth', value: '1992-05-14', confidence: 0.94 },
        { name: 'expiry_date', value: '2028-01-09', confidence: 0.97 },
        { name: 'class', value: 'C', confidence: 0.92 },
      ];

    case 'vehicle_papers':
    case 'proof_of_ownership':
      return [
        { name: 'registered_owner', value: 'Adaeze Okafor', confidence: 0.95 },
        { name: 'plate_number', value: 'KJA-428AA', confidence: 0.99 },
        { name: 'vin', value: 'JT2BF22K1W0123456', confidence: 0.93 },
        { name: 'engine_number', value: '2NZ-FE489201', confidence: 0.91 },
        { name: 'expiry_date', value: '2027-06-30', confidence: 0.95 },
      ];

    case 'receipt':
      return [
        { name: 'policy_number', value: 'POL-WHL-2026-9921', confidence: 0.94 },
        { name: 'insurance_provider', value: 'Leadway Assurance Co.', confidence: 0.97 },
        { name: 'plate_number', value: 'KJA-428AA', confidence: 0.98 },
        { name: 'amount_paid', value: '₦45,000.00', confidence: 0.99 },
        { name: 'expiry_date', value: '2027-06-30', confidence: 0.93 },
      ];

    case 'hackney_permit':
    case 'vio_certificate':
      return [
        { name: 'permit_number', value: 'HKN-LAG-2026-88', confidence: 0.92 },
        { name: 'plate_number', value: 'KJA-428AA', confidence: 0.97 },
        { name: 'issued_to', value: 'Adaeze Okafor', confidence: 0.94 },
        { name: 'expiry_date', value: '2026-11-01', confidence: 0.96 },
      ];

    case 'selfie':
      return [
        { name: 'face_detected', value: 'true', confidence: 0.99 },
        { name: 'liveness_score', value: '0.98', confidence: 0.98 },
      ];

    case 'national_id':
      return [
        { name: 'full_name', value: 'Adaeze Okafor', confidence: 0.96 },
        { name: 'nin', value: '12345678901', confidence: 0.98 },
        { name: 'date_of_birth', value: '1992-05-14', confidence: 0.95 },
      ];

    default:
      return [
        { name: 'document_type', value: String(documentType), confidence: 0.9 },
        { name: 'status', value: 'extracted', confidence: 0.85 },
      ];
  }
}
