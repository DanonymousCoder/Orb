# Data protection pack — Wheelers pilot

Task 1 of the Wheelers pilot PRD: the lawful basis has to exist before any real driver
document goes through Orb. Orb is **Wheelers' data processor**; Wheelers is the
**data controller**. These documents are engineering drafts written to be reviewed by a
Nigerian data-protection lawyer. **None of this is legal advice, and nothing here is in
force until the lawyer has reviewed it and Wheelers has signed the DPA.**

| Document                                                | Status                                                     | Owner of next step                                                        |
| :------------------------------------------------------ | :--------------------------------------------------------- | :------------------------------------------------------------------------ |
| [Privacy notice](privacy-notice.md) (shown in the app)  | Draft `2026-12-22.draft-1` shipped behind the consent gate | Lawyer review, then bump version                                          |
| [Data processing agreement](dpa-draft.md)               | Draft                                                      | Lawyer review → Wheelers signature                                        |
| [DPIA](dpia.md)                                         | Draft                                                      | Lawyer review; Wheelers (as controller) adopts it                         |
| [Retention schedule](retention-schedule.md)             | Draft on provisional periods                               | Wheelers confirms regulator-required periods                              |
| [Cross-border transfer basis](cross-border-transfer.md) | Draft; region decision open                                | Founder + Wheelers decide region; lawyer confirms the transfer instrument |

## What the code already enforces

- An applicant cannot upload a document, change their details or submit until they accept
  the privacy notice in force (`POST /applications/:token/consent`, HTTP 428 otherwise).
- The acceptance is stored on the application (`applicant.consentedAt`,
  `applicant.consentNoticeVersion`, `applicant.consentNoticeFingerprint`) and written to the
  audit log as `CONSENT_ACCEPTED`. The fingerprint is a SHA-256 of the exact text shown,
  business name included, so the record proves which wording was accepted.
- The API serves the notice and its fingerprint; the web app sends both back on acceptance,
  and the API refuses anything but the notice in force. A test pins the fingerprint of each
  version, so the wording cannot change without a new version.
- The notice text and its version live in one place, `packages/shared/src/privacy-notice.ts`,
  read by both the API and the web app. Changing the text means bumping
  `PRIVACY_NOTICE_VERSION`; anyone who accepted an older version is asked again before
  they can upload or submit.
- Covered by `apps/api/tests/consent.test.ts` and the browser journey (`pnpm run test:e2e`).

## Definition of done for task 1 (from the PRD)

- [x] An applicant cannot upload without accepting the current notice.
- [x] The acceptance is in the audit log.
- [ ] DPA, DPIA and retention schedule reviewed by a Nigerian data-protection lawyer.
- [ ] Notice reviewed by the lawyer; final text shipped under a new version.
- [ ] Wheelers has signed the DPA.
- [ ] Region decided with Wheelers and the transfer basis written down and approved.

**No real driver document is processed until every box is ticked.**

## Decisions waiting on people, not code

1. **Hosting region.** Nigeria has no Google Cloud region. See
   [cross-border-transfer.md](cross-border-transfer.md) for the options. Any change moves
   driver data to a new country, so it is a founder + Wheelers decision.
2. **Gemini access path.** Orb calls Gemini through the Gemini Developer API with an API key,
   which gives no control over where documents are processed. Moving to Vertex AI is a
   change of service terms and possibly of processing location: founder decision.
3. **Retention periods.** 90 days for images and extracted fields, 7 years for decision
   records, are placeholders until Wheelers says what its regulator requires.
4. **Wheelers' privacy contact.** The notice tells drivers to contact Wheelers; the lawyer
   will likely want a named contact (DPO or email) in the notice.
5. **Lawful basis.** The PRD asks for consent to be recorded. Whether consent is the right
   primary basis, or whether Wheelers relies on contract or legitimate interest with the
   notice as transparency, is for the lawyer. The recorded acceptance is useful either way.
