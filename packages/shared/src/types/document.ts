export type DocumentType =
  | 'drivers_licence'
  | 'hackney_permit'
  | 'vio_certificate'
  | 'vehicle_papers'
  | 'proof_of_ownership'
  | 'receipt'
  | 'selfie'
  | 'national_id';

export interface ExtractedField {
  name: string;
  value: string;
  confidence: number; // 0 to 1
  editedByStaff?: boolean;
}

export interface Document {
  id: string;
  type: DocumentType;
  fileName: string;
  mimeType: string;
  storagePath: string;
  perceptualHash?: string;
  /** SHA-256 of the stored file bytes. */
  contentHash?: string;
  uploadedAt: string;
  extractedFields: ExtractedField[];
}
