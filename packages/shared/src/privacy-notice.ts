/**
 * The privacy notice an applicant must accept before uploading anything.
 *
 * The API and the web app both read this module, so the text a driver sees and the
 * version the API records can never drift apart. Changing any wording means bumping
 * PRIVACY_NOTICE_VERSION: applicants who accepted an older version are asked again
 * before they can upload or submit.
 *
 * DRAFT: the wording awaits review by a Nigerian data-protection lawyer and the
 * retention periods await Wheelers' confirmation (docs/privacy/README.md).
 */
export const PRIVACY_NOTICE_VERSION = '2026-12-22.draft-1';

export interface PrivacyNoticeSection {
  heading: string;
  body: string;
}

export interface PrivacyNotice {
  version: string;
  title: string;
  /** The short version shown above the checkbox. */
  summary: string;
  sections: PrivacyNoticeSection[];
  /** The sentence the applicant ticks to accept. */
  acceptLabel: string;
}

/** The notice for an applicant invited by `partnerName` (the data controller). */
export function privacyNotice(partnerName: string): PrivacyNotice {
  return {
    version: PRIVACY_NOTICE_VERSION,
    title: 'How your information is used',
    summary: `${partnerName} uses Orb to check your documents. We read the photos you upload, check the details, and ${partnerName} staff make the final decision. Your photos are deleted 90 days after that decision.`,
    sections: [
      {
        heading: 'Who is responsible',
        body: `${partnerName} decides how your information is used (the data controller). Orb checks your documents for ${partnerName} and follows its instructions (the data processor).`,
      },
      {
        heading: 'What we collect',
        body: 'Your name, phone number and vehicle details, photos of your documents, and the details read from them: permit and plate numbers, the name on the document and its expiry date.',
      },
      {
        heading: 'Why',
        body: `To check that your documents are valid and belong to you and your vehicle, so ${partnerName} can decide on your application. A computer reads the documents and checks the details. It never decides on its own: a person at ${partnerName} makes the final decision.`,
      },
      {
        heading: 'Who can see it',
        body: `${partnerName} compliance staff, the Orb staff who run the service, and the companies we use to run it: Google Cloud (storage and hosting) and Google Gemini (reading the documents).`,
      },
      {
        heading: 'Where it is kept',
        body: 'Your information is stored and processed by Google outside Nigeria, under safeguards set out in our agreement with your company and approved under Nigerian data-protection law.',
      },
      {
        heading: 'How long we keep it',
        body: `Document photos and the details read from them are deleted 90 days after ${partnerName} decides on your application. A record of the decision, without your photos, is kept for 7 years.`,
      },
      {
        heading: 'Your rights',
        body: `You can ask to see, correct or delete your information, or withdraw your agreement, at any time by contacting ${partnerName}. Withdrawing stops your application. You can also complain to the Nigeria Data Protection Commission (ndpc.gov.ng).`,
      },
    ],
    acceptLabel: `I have read how my information is used and I agree to Orb checking my documents for ${partnerName}.`,
  };
}
