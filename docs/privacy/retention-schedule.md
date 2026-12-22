# Retention schedule — DRAFT

Periods marked **provisional** are the PRD's placeholders until Wheelers confirms what its
regulator requires (PRD open question 2). Task 5 will make every period configuration, not
code, so a change needs no redeploy. Until then **none of these periods is enforced
automatically**: there is no deletion job yet.

The clock for "after final decision" starts at the staff decision that makes the
application `cleared` or `rejected`. Applications that never reach a decision use the
"abandoned" rule.

| Data                                                                                  | Where it lives              | Kept for                                                            | Basis / reason                                             | Enforced by                                                             |
| :------------------------------------------------------------------------------------ | :-------------------------- | :------------------------------------------------------------------ | :--------------------------------------------------------- | :---------------------------------------------------------------------- |
| Document images                                                                       | Object storage (GCS bucket) | **90 days after final decision** (provisional)                      | Needed only to verify and to answer disputes shortly after | Task 5 retention job                                                    |
| Extracted fields (names, permit and plate numbers, expiry dates)                      | Application record          | **90 days after final decision** (provisional)                      | Same as the images they were read from                     | Task 5 retention job                                                    |
| Applicant contact details (name, phone, email, vehicle details)                       | Application record          | **90 days after final decision** (provisional)                      | Needed to contact the driver during onboarding             | Task 5 retention job                                                    |
| Decision record: outcome, decision time, reviewer, check results without field values | Application record          | **7 years** (provisional)                                           | Evidence that Wheelers onboarded the driver properly       | Task 5 retention job                                                    |
| Audit events                                                                          | Application record          | **7 years** (provisional), with personal data removed after 90 days | "If it isn't in the audit log, it didn't happen"           | Task 5 retention job                                                    |
| Consent record (time + notice version)                                                | Application record + audit  | **7 years** (provisional)                                           | Proof the driver was informed                              | Task 5 retention job                                                    |
| Abandoned applications (link never completed)                                         | All of the above            | **30 days after the link expires** (proposed)                       | Nothing to decide; no reason to keep                       | Task 5 retention job                                                    |
| Request logs (method, redacted path, status, client IP)                               | Cloud Logging               | **30 days** (Cloud Logging default; confirm)                        | Operations and incident response                           | Cloud Logging bucket retention                                          |
| Backups (from task 3)                                                                 | Cloud SQL backups           | Rolling **7–35 days** (to set)                                      | Recovery                                                   | Cloud SQL settings; deleted data ages out of backups within this window |

## Known gaps found while writing this

- The `APPLICATION_CREATED` audit event stores the driver's **full name** in its detail.
  The PRD requires the audit entry left after a deletion to hold no personal data, so task 5
  must strip or avoid personal fields in audit details.
- Request logs record the client **IP address**. It is personal data, kept for operations;
  the 30-day log retention covers it, but it should be listed in the DPIA (it is).
- Backups hold deleted data until they age out. The notice and the deletion answer to a
  driver should say "within N days, including backups".

## Driver deletion requests (until task 5 ships)

There is no admin action yet. A request that arrives during the pilot is handled by the Orb
operator by hand and logged; task 5 replaces this with an admin action and a drill.
