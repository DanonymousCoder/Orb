import {
  GoogleGenAI,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import { DEFAULT_GEMINI_MODEL } from '../extraction/gemini.js';

export interface DraftFixModelClient {
  models: {
    generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse>;
  };
}

export interface DraftFixIssue {
  documentName?: string;
  fieldNames?: string[];
  reason: string;
}

export interface DraftFixInput {
  driverFirstName: string;
  issues: DraftFixIssue[];
  missingDocuments?: string[];
}

export interface DraftFixOptions {
  mode?: string;
  apiKey?: string;
  model?: string;
  client?: DraftFixModelClient;
}

export interface DraftFixResult {
  message: string;
  source: 'ai' | 'template';
}

// Global hook for test mock injection
let testClientOverride: DraftFixModelClient | null = null;

export function setDraftFixClientForTesting(client: DraftFixModelClient | null): void {
  testClientOverride = client;
}

export function getDraftFixClientForTesting(): DraftFixModelClient | null {
  return testClientOverride;
}

/**
 * Builds the plain-English WhatsApp message prompt for Gemini.
 * Contains ONLY check reasons, document type names, field names, and driver first name.
 * Strictly excludes document images, ID numbers, and applicant phone number.
 */
export function buildDraftPrompt(
  driverFirstName: string,
  issues: DraftFixIssue[],
  missingDocs: string[] = [],
): string {
  const issueLines = issues.map((issue) => {
    const parts: string[] = [];
    if (issue.documentName) parts.push(`Document: ${issue.documentName}`);
    if (issue.fieldNames && issue.fieldNames.length > 0) {
      parts.push(`Field(s): ${issue.fieldNames.join(', ')}`);
    }
    parts.push(`Reason: ${issue.reason}`);
    return `- ${parts.join(' | ')}`;
  });

  const missingLines = missingDocs.map((doc) => `- Missing required document: ${doc}`);

  const items = [...issueLines, ...missingLines].join('\n') || '- Please review and re-upload your documents.';

  return [
    `Write a short, polite, plain-English message suitable for WhatsApp, addressed to the driver by first name (${driverFirstName}).`,
    `Rules:`,
    `- Address the driver by first name: "${driverFirstName}".`,
    `- List exactly which document to resend and the specific reason from the input.`,
    `- Do not invent any facts, dates or requirements that are not in the input.`,
    `- Do not say the documents are fake or suspicious.`,
    `- Under 90 words total.`,
    `- Output only the message text itself without quotes, labels, or markdown formatting.`,
    ``,
    `Input:`,
    items,
  ].join('\n');
}

/**
 * Deterministic template fallback built from the same check reasons.
 */
export function buildTemplateMessage(
  driverFirstName: string,
  issues: DraftFixIssue[],
  missingDocs: string[] = [],
): string {
  const parts: string[] = [];
  parts.push(`Hi ${driverFirstName},`);
  parts.push(
    `Thanks for sending your documents. To complete your review, please re-upload the following:`,
  );

  const items: string[] = [];
  for (const issue of issues) {
    if (issue.documentName) {
      items.push(`• ${issue.documentName}: ${issue.reason}`);
    } else {
      items.push(`• ${issue.reason}`);
    }
  }
  for (const missing of missingDocs) {
    items.push(`• ${missing}: document is required, please upload.`);
  }

  if (items.length > 0) {
    parts.push(items.join('\n'));
  } else {
    parts.push(`• Please check your documents and re-upload clear, valid copies.`);
  }

  parts.push(`Please send valid copies at your earliest convenience. Thank you!`);
  return parts.join('\n\n');
}

/**
 * Drafts a fix message using Gemini if live mode is enabled, or falls back to
 * the deterministic template if in stub mode, missing API key, or if the model call fails.
 */
export async function draftFixMessage(
  input: DraftFixInput,
  options: DraftFixOptions = {},
): Promise<DraftFixResult> {
  const mode = options.mode ?? process.env.API_MODE ?? 'stub';
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY ?? '';
  const isKeyUsable = typeof apiKey === 'string' && apiKey.length > 20 && !apiKey.startsWith('your-');
  const activeClient = options.client ?? testClientOverride;

  const fallback = (): DraftFixResult => ({
    message: buildTemplateMessage(input.driverFirstName, input.issues, input.missingDocuments),
    source: 'template',
  });

  // If not live and no test client override, use deterministic template
  if (mode !== 'live' && !activeClient) {
    return fallback();
  }

  // If live mode without usable key and no client provided
  if (!activeClient && !isKeyUsable) {
    return fallback();
  }

  try {
    const client = activeClient ?? new GoogleGenAI({ apiKey });
    const model = options.model ?? process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL;
    const prompt = buildDraftPrompt(input.driverFirstName, input.issues, input.missingDocuments);

    const response = await client.models.generateContent({
      model,
      contents: [{ text: prompt }],
      config: {
        temperature: 0.2,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return fallback();
    }

    return {
      message: text,
      source: 'ai',
    };
  } catch {
    return fallback();
  }
}
