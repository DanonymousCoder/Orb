import type { Application, ApplicationStatus, DocumentType, Document, StaffUser } from '@orb/shared';

function resolveUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (typeof window !== 'undefined') {
    // In browser, call relative /api/* on web origin (proxied by Next.js rewrites)
    return `/api${cleanPath}`;
  }
  const apiOrigin =
    process.env.INTERNAL_API_URL ||
    process.env.API_ORIGIN ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:3001';
  return `${apiOrigin.replace(/\/+$/, '')}${cleanPath}`;
}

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
  const url = resolveUrl(path);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  // Forward bearer token fallback from localStorage if present
  if (typeof window !== 'undefined') {
    try {
      const token = localStorage.getItem('orb_staff_token');
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    } catch {
      // ignore
    }
  }

  const response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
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
   * as "precheck_passed" or "in_review". Fails with 422 if required documents are missing.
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

  /**
   * Record that a staff reviewer opened an application detail page.
   */
  async recordReviewOpened(
    applicationId: string,
  ): Promise<{ message: string; application: Application }> {
    return request<{ message: string; application: Application }>(
      `/applications/${encodeURIComponent(applicationId)}/review-opened`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
    );
  },

  /**
   * Validate an applicant token for /apply/[token].
   * Rejects unknown (404), expired (410), or already-submitted (409) tokens with clear errors.
   */
  async validateToken(token: string): Promise<{
    valid: boolean;
    applicationId: string;
    businessId: string;
    status: string;
    applicant?: { fullName: string; phoneNumber?: string; vehiclePlateNumber?: string };
    documents?: Array<{ id: string; type: string; fileName: string }>;
    message?: string;
  }> {
    return request(`/apply/validate/${encodeURIComponent(token)}`);
  },

  /**
   * Staff login with email and password verified server-side against env variables.
   */
  async login(
    email: string,
    password: string,
  ): Promise<{ success: boolean; user: StaffUser; token: string }> {
    const res = await request<{ success: boolean; user: StaffUser; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res?.user && typeof window !== 'undefined') {
      try {
        localStorage.setItem('orb_staff_user', JSON.stringify(res.user));
        if (res.token) {
          localStorage.setItem('orb_staff_token', res.token);
        }
      } catch {
        // ignore
      }
    }
    return res;
  },

  /**
   * Staff logout.
   */
  async logout(): Promise<void> {
    try {
      await request('/auth/logout', { method: 'POST', body: JSON.stringify({}) });
    } finally {
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem('orb_staff_user');
          localStorage.removeItem('orb_staff_token');
        } catch {
          // ignore
        }
      }
    }
  },

  /**
   * Request an AI or template drafted fix message for the driver.
   */
  async draftFixMessage(
    applicationId: string,
  ): Promise<{ message: string; source: 'ai' | 'template' }> {
    return request<{ message: string; source: 'ai' | 'template' }>(
      `/review/applications/${encodeURIComponent(applicationId)}/draft-fix-message`,
      { method: 'POST', body: JSON.stringify({}) },
    );
  },
};
