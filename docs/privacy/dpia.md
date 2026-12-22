# Data protection impact assessment — DRAFT

Orb document checks for the Wheelers pilot. Prepared by Orb (processor) for Wheelers
(controller) to adopt. The NDPA 2023 requires a DPIA where processing is likely to
result in high risk: here, systematic automated reading of identity-linked documents for
an onboarding decision. **Draft for review by a Nigerian data-protection lawyer; not
legal advice.**

## 1. What the processing is

Wheelers staff create an application with a driver's name and phone number (plate
optional). The driver gets a link, accepts the privacy notice, confirms contact and
vehicle details and photographs a **Hackney Permit** and a **VIO Inspection Certificate**.
Orb stores the photos, sends each one to Google Gemini to read named fields
(`ExtractedField[]` with a 0–1 confidence), and runs deterministic checks: name match,
plate match, expiry, confidence threshold, reused-image detection. Any warning or failure
sends the application to a human reviewer (`in_review`). All checks passing gives
`precheck_passed`, which **still needs a staff decision** (`cleared`, `needs_fix` or
`rejected`). The model never sets a status.

**Scale:** about [N] drivers a month (PRD open question 1, to fill in).

## 2. Data

| Category             | Items                                                                                     | Source                         |
| :------------------- | :---------------------------------------------------------------------------------------- | :----------------------------- |
| Identity and contact | full name, phone, optional email                                                          | Wheelers staff, driver         |
| Vehicle              | plate number, make, year, operating city                                                  | Wheelers staff, driver         |
| Document images      | photos of the Hackney Permit and VIO certificate (may show other details printed on them) | driver                         |
| Extracted fields     | permit number, plate number, name on document, expiry date                                | Gemini, corrected by reviewers |
| Image fingerprints   | perceptual and content hashes, used to detect reused images                               | computed by Orb                |
| Decision data        | check results, decision, reviewer name, timings, notes                                    | Orb, reviewers                 |
| Consent record       | time accepted, notice version                                                             | driver                         |
| Technical            | client IP address in request logs                                                         | automatic                      |

No special-category data is collected on purpose. Photos can incidentally show a face or
other details if the driver photographs the wrong document; reviewers should mark such
uploads as needing a fix.

## 3. Necessity and proportionality

- **Purpose:** to let Wheelers confirm that a driver's commercial permits are genuine, current
  and theirs before onboarding. This is a regulatory and safety need.
- **Minimisation:** only the two documents Wheelers' config requires (`wheelers.ts`); only
  the fields the checks need; no selfie, liveness, BVN or NIN in this pilot.
- **Lawful basis:** for the controller to decide with the lawyer (contract, legitimate
  interest, legal obligation or consent). Orb records an informed acceptance of the notice
  before any upload in all cases.
- **Human decision:** every outcome is a staff decision. The automated part can only send
  an application to a human sooner. It cannot clear or reject anyone alone.
- **Retention:** see [retention-schedule.md](retention-schedule.md).

## 4. Risks and mitigations

| #   | Risk to drivers                                          | Likelihood / severity (before) | Mitigation                                                                                                                                       | Status                                   | Residual                   |
| :-- | :------------------------------------------------------- | :----------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------- | :------------------------- |
| 1   | A wrong automated read wrongly clears or blocks a driver | Medium / High                  | Code decides, never the model; low confidence → review; staff decision always final; accuracy measured on real documents before go-live (task 2) | Rules in place; measurement **not done** | Medium until task 2 passes |
| 2   | Driver doesn't know how their data is used               | High / Medium                  | Versioned notice before upload, acceptance recorded and audited                                                                                  | **Done** (draft text)                    | Low after lawyer review    |
| 3   | Unauthorised staff access                                | Medium / High                  | Per-tenant access, role checks, session revocation, rate limits; per-person accounts with MFA (task 4)                                           | Partial: shared env-var login today      | **High until task 4**      |
| 4   | Data kept longer than needed                             | High / Medium                  | Retention schedule; automatic deletion job (task 5)                                                                                              | Schedule drafted, **not enforced**       | Medium until task 5        |
| 5   | Driver cannot get their data deleted or exported         | Medium / Medium                | Admin export and delete action (task 5); manual process meanwhile                                                                                | **Not built**                            | Medium until task 5        |
| 6   | Transfer outside Nigeria without a valid basis           | High / High                    | Region decision and transfer instrument ([cross-border-transfer.md](cross-border-transfer.md))                                                   | **Open**                                 | **High until decided**     |
| 7   | AI provider reuses images                                | Low–Medium / High              | Use Gemini under Google Cloud data processing terms (Vertex AI), not consumer or free-tier terms                                                 | **Open**: Developer API today            | Medium until switched      |
| 8   | Personal data in logs                                    | Medium / Medium                | Logger redacts tokens, bodies, IDs and plates; IP kept for 30 days                                                                               | Done; IP retention to confirm            | Low                        |
| 9   | Applicant link leaked or forwarded                       | Medium / Medium                | Unguessable tokens, 7-day expiry, renewal by staff, tokens redacted from logs                                                                    | Done                                     | Low                        |
| 10  | Data loss or corruption                                  | Medium / High                  | Snapshot storage today; Postgres with backups and a restore drill (task 3)                                                                       | **Not built**                            | Medium until task 3        |
| 11  | Breach not reported in time                              | Low / High                     | Breach runbook: notify Wheelers at once so it can meet the 72-hour NDPC deadline (task 7)                                                        | **Not built**                            | Medium until task 7        |
| 12  | A reused or forged document gets through                 | Medium / High                  | Exact and look-alike image detection; expiry and consistency checks; KYC lookup later (task 8)                                                   | Partly done                              | Medium                     |

## 5. Sign-off

Go-live with real drivers needs residual risks 1, 3 and 6 brought down to an acceptable
level, plus a signed DPA. That means task 2 passed, task 4 shipped and the region decided.
The other open items must have a dated plan the controller accepts.

| Role                   | Name | Date | Decision |
| :--------------------- | :--- | :--- | :------- |
| Orb (processor)        |      |      |          |
| Wheelers (controller)  |      |      |          |
| Data-protection lawyer |      |      |          |
