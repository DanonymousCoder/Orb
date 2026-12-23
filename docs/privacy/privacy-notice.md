# Privacy notice — applicant welcome screen

**Source of truth:** `packages/shared/src/privacy-notice.ts`. The text below is a copy for
the lawyer's review; if it ever differs from the code, the code is what drivers saw.

**Version in force:** `2026-12-22.draft-1` (draft, not yet reviewed).

## Where and how it is shown

On the first screen of the applicant link (`/apply/:token`), before anything can be
uploaded: a short summary, a "Read the full notice" expander with every section, and a
checkbox the driver must tick before **Start** is enabled. Ticking and pressing Start calls
`POST /applications/:token/consent` with the version the driver was shown. The API refuses
any version other than the one in force (HTTP 409), and refuses uploads, detail changes and
submission until a current acceptance is recorded (HTTP 428).

## Text (partner name: Wheelers)

**How your information is used**

Wheelers uses Orb to check your documents. We read the photos you upload, check the
details, and Wheelers staff make the final decision. Your photos are deleted 90 days after
that decision.

- **Who is responsible.** Wheelers decides how your information is used (the data
  controller). Orb checks your documents for Wheelers and follows its instructions (the
  data processor).
- **What we collect.** Your name, phone number and vehicle details, photos of your
  documents, and the details read from them: permit and plate numbers, the name on the
  document and its expiry date.
- **Why.** To check that your documents are valid and belong to you and your vehicle, so
  Wheelers can decide on your application. A computer reads the documents and checks the
  details. It never decides on its own: a person at Wheelers makes the final decision.
- **Who can see it.** Wheelers compliance staff, the Orb staff who run the service, and the
  companies we use to run it: Google Cloud (storage and hosting) and Google Gemini (reading
  the documents).
- **Where it is kept.** Your information is stored and processed by Google outside
  Nigeria, under safeguards set out in our agreement with your company and approved under
  Nigerian data-protection law.
- **How long we keep it.** Document photos and the details read from them are deleted 90
  days after Wheelers decides on your application. A record of the decision, without your
  photos, is kept for 7 years.
- **Your rights.** You can ask to see, correct or delete your information, or withdraw your
  agreement, at any time by contacting Wheelers. Withdrawing stops your application. You
  can also complain to the Nigeria Data Protection Commission (ndpc.gov.ng).

Checkbox: _I have read how my information is used and I agree to Orb checking my documents
for Wheelers._

## Points for the lawyer

- "Where it is kept" makes a promise (approved safeguards) that is only true once the
  transfer instrument in [cross-border-transfer.md](cross-border-transfer.md) is in place.
  It must not go live before then.
- The retention periods are provisional ([retention-schedule.md](retention-schedule.md)).
- The rights paragraph names no contact; Wheelers should supply one.
- Plain English only today. Ask Wheelers whether drivers need Yoruba, Hausa, Igbo or
  Pidgin versions.

## Changing the notice

1. Edit `privacy-notice.ts` and this copy together.
2. Bump `PRIVACY_NOTICE_VERSION` (date + label, e.g. `2027-01-15.v1`).
3. Every applicant who accepted an older version is asked again before they can upload or
   submit; already-submitted applications are not affected.
