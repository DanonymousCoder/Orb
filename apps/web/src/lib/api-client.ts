import type {
  Application,
  ApplicationStatus,
  DocumentType,
  Document,
  PrivacyNotice,
  StaffUser,
} from '@orb/shared';

import { clearStaffSession, setStaffSession } from './auth';

export type ApplicantApplication = Pick<Application, 'id' | 'status'>;

export interface ApplicantInvite {
  valid: boolean;
  applicationId: string;
  businessId: string;
  status: ApplicationStatus;
  decisionNote?: string;
  requestedDocuments: DocumentType[];
  replacedDocuments: DocumentType[];
  documents: Array<{ id: string; type: DocumentType; fileName: string }>;
  applicant: {
    fullName: string;
    phoneNumber?: string;
    vehiclePlateNumber?: string;
    plateLocked: boolean;
    vehicleMake?: string;
    vehicleYear?: string;
    city?: string;
  };
  /** The privacy notice in force, as the API checks it, and whether this applicant accepted it. */
  consent: {
    noticeVersion: string;
    /** Identifies the exact text shown; sent back on acceptance. */
    noticeFingerprint: string;
    accepted: boolean;
    /** True when the applicant accepted an earlier version of the notice. */
    updatedSinceAccepted: boolean;
    notice: PrivacyNotice;
  };
}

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
    // A reviewer whose session has ended is sent to sign in, then brought back
    if (response.status === 401 && typeof window !== 'undefined') {
      const { pathname } = window.location;
      if (pathname === '/review' || pathname.startsWith('/review/')) {
        clearStaffSession();
        window.location.assign(`/signin?redirect=${encodeURIComponent(pathname)}`);
      }
    }
    // The privacy notice changed since this page loaded: reloading fetches the new
    // notice and brings the applicant back to the welcome screen to accept it
    if (response.status === 428 && typeof window !== 'undefined') {
      window.location.reload();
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
   * Attach an uploaded document to an application (applicant link token).
   */
  async attachDocument(
    token: string,
    document: {
      type: DocumentType;
      fileName: string;
      /** Raw base64 or a data URL. Required by the API when it runs in live mode. */
      contentBase64?: string;
    },
  ): Promise<{
    message: string;
    document: Pick<Document, 'id' | 'type' | 'fileName'>;
    application: ApplicantApplication;
  }> {
    return request(`/applications/${encodeURIComponent(token)}/documents`, {
      method: 'POST',
      body: JSON.stringify(document),
    });
  },

  /**
   * Applicant accepts the privacy notice they were shown. Required before any upload.
   */
  async acceptPrivacyNotice(
    token: string,
    shown: { noticeVersion: string; noticeFingerprint: string },
  ): Promise<{
    message: string;
    consent: { noticeVersion: string; noticeFingerprint: string; acceptedAt: string };
  }> {
    return request(`/applications/${encodeURIComponent(token)}/consent`, {
      method: 'POST',
      body: JSON.stringify(shown),
    });
  },

  /**
   * Applicant confirms contact and vehicle details.
   */
  async saveApplicantDetails(
    token: string,
    details: {
      phoneNumber: string;
      vehiclePlateNumber?: string;
      vehicleMake?: string;
      vehicleYear?: string;
      city?: string;
    },
  ): Promise<{ message: string; application: ApplicantApplication }> {
    return request(`/applications/${encodeURIComponent(token)}/details`, {
      method: 'POST',
      body: JSON.stringify(details),
    });
  },

  /**
   * Submit for verification: runs the rules pipeline and returns the application
   * as "precheck_passed" or "in_review". Fails with 422 if required documents are missing.
   */
  async submitApplication(
    token: string,
  ): Promise<{ message: string; application: ApplicantApplication }> {
    return request(
      `/applications/${encodeURIComponent(token)}/submit`,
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
    requestedDocuments?: DocumentType[],
  ): Promise<{ message: string; application: Application }> {
    return request<{ message: string; application: Application }>(
      `/applications/${encodeURIComponent(applicationId)}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, note, requestedDocuments }),
      },
    );
  },

  /**
   * Save reviewer corrections to extracted fields; the API re-runs the checks.
   */
  async saveFields(
    applicationId: string,
    documentId: string,
    fields: Array<{ name: string; value: string }>,
  ): Promise<{ message: string; application: Application }> {
    return request(
      `/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(documentId)}/fields`,
      { method: 'POST', body: JSON.stringify({ fields }) },
    );
  },

  /**
   * Give the applicant's link another 7 days.
   */
  async renewLink(applicationId: string): Promise<{ message: string; application: Application }> {
    return request(`/applications/${encodeURIComponent(applicationId)}/renew-link`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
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
  async validateToken(token: string): Promise<ApplicantInvite> {
    return request(`/apply/validate/${encodeURIComponent(token)}`);
  },

  /**
   * Staff login with email and password verified server-side against env variables.
   */
  async login(email: string, password: string): Promise<{ success: boolean; user: StaffUser }> {
    const res = await request<{ success: boolean; user: StaffUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    // The session itself lives in an HttpOnly cookie; only display details are kept
    if (res?.user) setStaffSession(res.user);
    return res;
  },

  /**
   * Staff logout. Throws if the server could not clear the session cookie.
   */
  async logout(): Promise<void> {
    await request('/auth/logout', { method: 'POST', body: JSON.stringify({}) });
    clearStaffSession();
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
