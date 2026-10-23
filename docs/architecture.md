# Orb Architecture & Specifications

## 1. System Overview

Orb is designed around strict separation of concerns:

- **Vision Extraction (Gemini API via official Google GenAI SDK)**: Transforms visual pixels from camera captures or scans into key-value pairs (`ExtractedField[]`).
- **Pure Rules Engine (`@orb/rules`)**: Accepts structured fields and outputs standardized `CheckResult` objects. Functions are pure: deterministic, synchronous, without network access or AI dependencies.
- **Business Configuration (`@orb/config`)**: Holds per-tenant rules and thresholds (`wheelers`, `bux`).
- **Staff Escalation (`apps/web`)**: Provides visibility into reasons behind flags and enables human reviewers to request fixes or render final decisions.

## 2. Decision Pipeline Flowchart

```
[Applicant Uploads Documents]
              │
              ▼
[Gemini Vision Model Extraction] ──> ExtractedField[] (with confidence 0-1)
              │
              ▼
[Deterministic Business Rules Engine]
   ├─ checkExpiry (warning window & expired status)
   ├─ checkNameConsistency (transposed token & partial overlap matching)
   ├─ checkPlateConsistency (Nigerian plate normalization & validation)
   ├─ checkAgainstProvider (mocked registry matching)
   └─ detectReusedImage (Hamming distance perceptual hash comparison)
              │
              ├────────────────────────┐
              ▼                        ▼
        [All Passed]           [Any Flag Raised]
              │                        │
              ▼                        ▼
  Marked "precheck_passed"       Flagged "in_review"
              │                        │
              └───────────┬────────────┘
                          ▼
              Routed to Staff Review Queue
                          │
                          ▼
               Signed-in Staff Decision:
          "cleared" | "needs_fix" | "rejected"
```

## 3. Configured Businesses

1. **Wheelers (`wheelers`)**:
   - Focus: Commercial fleet mobility.
   - Required Documents: Driver's Licence, Vehicle Registration Papers, Third-Party/Comprehensive Insurance.
   - Expiry Warning Window: 30 days.
   - Specific Checks: Name consistency across all documents, plate number match on vehicle papers and insurance, valid insurance policy.

2. **Bux (`bux`)**:
   - Focus: Express transit & delivery haulage.
   - Required Documents: Driver's Licence, Vehicle Registration Papers.
   - Expiry Warning Window: 14 days.
   - Specific Checks: Name consistency, plate number match, expiry checks.
