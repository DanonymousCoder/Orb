import type { Application, ApplicationStatus, DocumentType, Document } from '@orb/shared';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorBody = await response.text();
    let message = `API request failed with status ${response.status}`;
    try {
      const parsed = JSON.parse(errorBody);
      message = parsed.message || message;
    } catch {
      // ignore
    }
    throw new ApiError(response.status, message);
  }

  return response.json();
}

export const orbApiClient = {
  /**
   * List applications with optional businessId and status filters.
   */
  async listApplications(params?: {
    businessId?: string;
    status?: ApplicationStatus;
  }): Promise<{ total: number; applications: Application[]; mode?: string }> {
    const query = new URLSearchParams();
    if (params?.businessId) query.set('businessId', params.businessId);
    if (params?.status) query.set('status', params.status);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ total: number; applications: Application[]; mode?: string }>(`/applications${qs}`);
  },

  /**
   * Check health and deployment mode of the API.
   */
  async getHealth(): Promise<{ status: string; apiMode: string; kycMode?: string }> {
    return request<{ status: string; apiMode: string; kycMode?: string }>('/health');
  },

  /**
   * Get application by ID or secure token.
   */
  async getApplication(idOrToken: string): Promise<Application> {
    return request<Application>(`/applications/${encodeURIComponent(idOrToken)}`);
  },

  /**
   * Create a new draft application.
   */
  async createApplication(data: {
    businessId: string;
    fullName: string;
    phoneNumber: string;
    email?: string;
    vehiclePlateNumber?: string;
  }): Promise<Application> {
    return request<Application>('/applications', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /**
   * Attach an uploaded document to an application.
   */
  async attachDocument(
    applicationIdOrToken: string,
    document: {
      type: DocumentType;
      fileName: string;
      mimeType: string;
      perceptualHash?: string;
      /** Raw base64 or a data URL. Required by the API when it runs in live mode. */
      contentBase64?: string;
    },
  ): Promise<{ message: string; document: Document; application: Application }> {
    return request<{ message: string; document: Document; application: Application }>(
      `/applications/${encodeURIComponent(applicationIdOrToken)}/documents`,
      {
        method: 'POST',
        body: JSON.stringify(document),
      },
    );
  },

  /**
   * Submit for verification: runs the rules pipeline and returns the application
   * as "cleared" or "in_review". Fails with 422 if required documents are missing.
   */
  async submitApplication(
    applicationIdOrToken: string,
  ): Promise<{ message: string; application: Application }> {
    return request<{ message: string; application: Application }>(
      `/applications/${encodeURIComponent(applicationIdOrToken)}/submit`,
      // Fastify rejects an empty body when Content-Type is application/json
      { method: 'POST', body: JSON.stringify({}) },
    );
  },

  /**
   * Staff review decision.
   */
  async submitDecision(
    applicationId: string,
    decision: 'cleared' | 'needs_fix' | 'rejected',
    note?: string,
    staffId?: string,
  ): Promise<{ message: string; application: Application }> {
    return request<{ message: string; application: Application }>(
      `/applications/${encodeURIComponent(applicationId)}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, note, staffId }),
      },
    );
  },
};
