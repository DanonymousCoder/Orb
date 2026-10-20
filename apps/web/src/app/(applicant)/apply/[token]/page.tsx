import React from 'react';
import { ApplicantFlowContainer } from '@/components/applicant/ApplicantFlowContainer';

interface ApplyPageProps {
  params: Promise<{ token: string }>;
  searchParams?: Promise<{ step?: string }>;
}

export default async function ApplicantApplyPage({ params, searchParams }: ApplyPageProps) {
  const { token } = await params;
  const search = searchParams ? await searchParams : {};
  const initialStep = search?.step ? parseInt(search.step, 10) : 1;

  return <ApplicantFlowContainer token={token} initialStep={initialStep} />;
}
