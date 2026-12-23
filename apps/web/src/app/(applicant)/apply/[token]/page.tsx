import React from 'react';
import { AlertCircle, Clock, CheckCircle2, ShieldAlert } from 'lucide-react';
import { ApplicantFlowContainer } from '@/components/applicant/ApplicantFlowContainer';
import { OrbHeader } from '@/components/OrbHeader';
import { orbApiClient, ApiError, type ApplicantInvite } from '@/lib/api-client';

interface ApplyPageProps {
  params: Promise<{ token: string }>;
}

export default async function ApplicantApplyPage({ params }: ApplyPageProps) {
  const { token } = await params;

  let validationError: {
    title: string;
    description: string;
    statusCode: number;
    icon: 'notFound' | 'expired' | 'alreadySubmitted' | 'generic';
  } | null = null;

  let invite: ApplicantInvite | null = null;

  try {
    invite = await orbApiClient.validateToken(token);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 404) {
        validationError = {
          statusCode: 404,
          title: 'Invalid Application Link',
          description:
            'This onboarding link is invalid or does not exist. Please check your invitation URL or contact your fleet manager for a new link.',
          icon: 'notFound',
        };
      } else if (err.status === 410) {
        validationError = {
          statusCode: 410,
          title: 'Application Link Expired',
          description:
            'This onboarding invitation has expired for your security. Please request a fresh invitation link from your company coordinator.',
          icon: 'expired',
        };
      } else if (err.status === 409) {
        validationError = {
          statusCode: 409,
          title: 'Application Already Submitted',
          description:
            'This application has already been submitted and is currently being processed. You do not need to resubmit your documents.',
          icon: 'alreadySubmitted',
        };
      } else {
        validationError = {
          statusCode: err.status,
          title: 'Verification Error',
          description: err.message || 'Unable to verify application token at this time.',
          icon: 'generic',
        };
      }
    } else {
      console.warn('Could not validate token via API:', err);
    }
  }

  // An API older than this web app sends no privacy notice, so consent cannot be asked
  // for: treat it like an API that is still being deployed rather than crash
  if (invite && !invite.consent?.notice) invite = null;

  if (!invite && !validationError) {
    validationError = {
      statusCode: 503,
      title: 'Service Unavailable',
      description: 'We could not check your link right now. Please try again in a few minutes.',
      icon: 'generic',
    };
  }

  if (validationError || !invite) {
    const error = validationError!;
    return (
      <div className="min-h-screen bg-slate-100/60 sm:py-8 flex flex-col items-center justify-start font-sans">
        <div className="w-full max-w-[430px] min-h-[580px] bg-white sm:rounded-[28px] sm:shadow-xl sm:border sm:border-slate-200/90 flex flex-col overflow-hidden">
          <OrbHeader partnerName="Orb Verification" />

          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-5 ${
                error.icon === 'alreadySubmitted'
                  ? 'bg-emerald-50 text-emerald-600'
                  : error.icon === 'expired'
                    ? 'bg-amber-50 text-amber-600'
                    : 'bg-rose-50 text-rose-600'
              }`}
            >
              {error.icon === 'alreadySubmitted' && <CheckCircle2 className="w-8 h-8" />}
              {error.icon === 'expired' && <Clock className="w-8 h-8" />}
              {error.icon === 'notFound' && <AlertCircle className="w-8 h-8" />}
              {error.icon === 'generic' && <ShieldAlert className="w-8 h-8" />}
            </div>

            <div className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-600 mb-3 font-mono">
              Status {error.statusCode}
            </div>

            <h1 className="text-xl font-bold text-slate-900 tracking-tight mb-2">{error.title}</h1>

            <p className="text-sm text-slate-600 leading-relaxed max-w-xs mb-8">
              {error.description}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <ApplicantFlowContainer token={token} invite={invite} />;
}
