# Orb Verification Test Set Results

**Run date:** 2026-10-23T21:16:32.212Z  
**API:** http://localhost:3001 (http)  
**apiMode:** `live` · **kycMode:** `stub` · **extraction:** `gemini` · **model:** `gemini-3.5-flash-lite`

## Totals

| Measure | Result |
| :--- | :--- |
| Documents tested | 1 of 1 (not run: 0) |
| By realness | real 0 · synthetic 1 · random 0 |
| Field accuracy (correct / expected) | 4/4 (100%) |
| Outcome match rate | 1/1 (100%) |
| Seconds per document | average 2.4 · max 2.4 |

## Misses (0)

None.

## Per document

| # | File | Type | Realness | Expected | Actual | Flags raised | Field accuracy | Seconds | Match |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :-: |
| 1 | `sample-docs/example-vio-synthetic.jpg` | `vio_certificate` | synthetic | `precheck_passed` | `precheck_passed` | none | 4/4 | 2.4 | ✅ yes |

## Field detail

| # | Field | Result | Confidence |
| :-: | :--- | :--- | :-: |
| 1 | `permit_number` | correct | 0.99 |
| 1 | `plate_number` | correct | 0.99 |
| 1 | `issued_to` | correct | 0.99 |
| 1 | `expiry_date` | correct | 0.99 |

## How this was measured

- Each case is a fresh Wheelers application; only the case document counts toward field accuracy.
- Seconds = upload plus extraction of the case document, excluding any rate-limit wait.
- Values compare ignoring case, spaces and hyphens; dates compare as YYYY-MM-DD (numeric dates read day first).
- `needs_fix` means the upload was rejected as unreadable. No reviewer decision is recorded by this script.
- Uploads mirror the web app, which sends no perceptual hash, so the reused-image check cannot fire in these runs.

> Document contents, base64 data and field values (ID numbers, plates, names) are never recorded in this report.
