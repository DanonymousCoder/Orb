# Data processing agreement — engineering draft

**Between** Wheelers Logistics & Mobility ("Controller") **and** [Orb legal entity]
("Processor").

**This is an engineering draft listing what the agreement has to cover and what Orb can
actually commit to. A Nigerian data-protection lawyer must turn it into the contract. Not
legal advice.** Square brackets mark facts still to supply.

## 1. Subject matter and duration

The Processor checks driver and vehicle documents for the Controller's driver onboarding
during the pilot, which runs [start date] to [end date], and any later rollout under a
further order. The agreement lasts as long as the Processor holds Controller data.

## 2. Nature and purpose

Collect document photos from drivers through a link, read named fields with an AI model,
run deterministic checks, and present results to Controller staff, who make every
decision. No automated decision has legal or similar effect without a staff decision.

## 3. Data subjects and data

Driver applicants invited by the Controller. Data categories as in [dpia.md](dpia.md)
section 2. No special-category data is processed on purpose.

## 4. Processor obligations

The Processor will:

1. process only on the Controller's documented instructions, meaning this agreement and the
   Controller's business configuration in Orb. If an instruction appears to breach the
   NDPA, the Processor tells the Controller;
2. ensure staff with access are bound to confidentiality and have individual accounts;
3. apply the security measures in Annex B;
4. engage only the sub-processors in Annex A. It gives [30] days' notice of any addition or
   change and lets the Controller object;
5. help the Controller answer data-subject requests (access, correction, deletion,
   objection, withdrawal) within [5] working days of a request;
6. notify the Controller **without undue delay and in any case within [24] hours** of
   becoming aware of a personal data breach, so the Controller can meet the NDPC's 72-hour
   deadline. The notice will contain what is known, and the Processor updates it as it
   learns more;
7. help with DPIAs and NDPC enquiries;
8. delete or return all Controller data at the end of the service, or on the retention
   schedule in [retention-schedule.md](retention-schedule.md), and certify deletion;
9. make available the information needed to show compliance, and allow audits on
   [reasonable notice, once a year];
10. transfer data outside Nigeria only as set out in Annex C.

## 5. Controller obligations

The Controller confirms it has a lawful basis to have the Processor collect and check
driver documents. It also confirms that the privacy notice shown to drivers (version
recorded per application) describes this processing. It will tell the Processor of any
data-subject request or regulator enquiry that needs the Processor's help.

## Annex A — sub-processors (current state; changes pending the region decision)

| Sub-processor                      | Service                                                                          | Location                                                                                | Data                                                     |
| :--------------------------------- | :------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- | :------------------------------------------------------- |
| Google Cloud                       | Cloud Run (hosting), Cloud Storage (document images), Cloud Build, Cloud Logging | `europe-west1`, Belgium                                                                 | All                                                      |
| Google (Gemini)                    | Reading fields from document images                                              | **Not controlled today** (Gemini Developer API). Proposed: Vertex AI in a pinned region | Document images, extracted fields                        |
| [KYC provider]                     | Licence and plate lookup                                                         | [TBD]                                                                                   | **Not in use during the pilot** (`checkProvider: false`) |
| [WhatsApp Business / SMS provider] | Sending the applicant link (task 6)                                              | [TBD]                                                                                   | Name, phone number, link                                 |

Adding the messaging and KYC providers needs the Controller's approval before go-live.

## Annex B — security measures

What exists in code today is marked ✅; what is committed for the pilot is marked ⏳ with
its PRD task.

- ✅ TLS in transit; Google-managed encryption at rest.
- ✅ Unguessable applicant links that expire after 7 days and are redacted from logs.
- ✅ Per-tenant access control and role checks (`read | review | admin`).
- ✅ Session revocation on sign-out; login and applicant-route rate limits.
- ✅ Logs redact tokens, document contents, IDs and plate numbers.
- ✅ Document files served with `no-store`, `nosniff` and a sandboxing CSP.
- ✅ Consent gate before any upload; consent in the audit log.
- ⏳ Individual staff accounts, argon2id passwords, TOTP MFA (task 4).
- ⏳ Database with backups, point-in-time recovery and a restore drill (task 3).
- ⏳ Automatic retention and per-driver delete and export (task 5).
- ⏳ Monitoring, alerting and breach runbook (task 7).

## Annex C — international transfers

[To complete from [cross-border-transfer.md](cross-border-transfer.md) once the region is
decided: destination(s), the ground relied on, and the instrument attached.]
