# Orb Verification Test Set Results

**Run Date:** 2026-10-22T15:59:05.627Z
**API Mode:** in-process
**Total Cases:** 3 | **Passed:** 3 | **Failed:** 0 | **Success Rate:** 100%

## Test Summary

| # | File | Document Type | Applicant Name | Expected | Actual | Flags Raised | Time | Match |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :-: | :-: |
| 1 | `sample-docs/sample_licence_valid.jpg` | `drivers_licence` | Adaeze Okafor | `cleared` | `cleared` | — | 15ms | ✅ YES |
| 2 | `sample-docs/sample_licence_mismatch.jpg` | `drivers_licence` | Musa Bello | `flagged` | `flagged` | `check-name-mismatch:doc-mvjq7mhj-7drd0d`, `check-name-mismatch:doc-mvjq7mhj-i4mbad`, `check-reused-image-exact:doc-mvjq7mhj-i4mbad`, `check-reused-image-exact:doc-mvjq7mhj-s5lxio` | 4ms | ✅ YES |
| 3 | `sample-docs/sample_receipt_duplicate.jpg` | `receipt` | Adaeze Okafor | `needs_fix` | `needs_fix` | `check-reused-image-similar:doc-mvjq7mhl-jp8g5o`, `check-reused-image-exact:doc-mvjq7mhl-fo7ffo`, `check-reused-image-exact:doc-mvjq7mhl-hcinwz` | 2ms | ✅ YES |

---

> **Confidentiality Notice:** Document contents, file data, and identifying registration numbers are never recorded in test reports.