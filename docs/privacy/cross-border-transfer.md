# Cross-border transfer basis — DRAFT

**Decision needed from the founder and Wheelers. Not legal advice; the lawyer confirms
the instrument.**

## Facts (checked 2026-12-22)

- Orb stores documents in Google Cloud `europe-west1` (Belgium) and builds images there
  (`cloudbuild*.yaml`).
- **Google Cloud has no region in Nigeria**, and none has been announced. Lagos hosts a
  network interconnect site, which is not a place where data is stored or processed. The
  closest region is **Johannesburg, `africa-south1`**, live since January 2024.
- Orb reads documents with **Gemini through the Gemini Developer API** (API key, `@google/genai`).
  That path gives no control over where an image is processed.
- Vertex AI lists `africa-south1` as a location, but Google's Gemini data-residency tables
  give **no in-region processing guarantee there**. So moving storage to Johannesburg does not
  keep Gemini processing in Africa.

Sources: Google Cloud Vertex AI [locations](https://docs.cloud.google.com/vertex-ai/docs/general/locations)
and [data residency](https://cloud.google.com/vertex-ai/generative-ai/docs/learn/data-residency)
pages; NDPC [GAID 2025](https://ndpc.gov.ng/wp-content/uploads/2025/07/NDP-ACT-GAID-2025-MARCH-20TH.pdf).
Re-check the live Google pages before deciding; they change.

## What the law asks (to be confirmed by the lawyer)

The NDPA 2023 (Part VIII, sections 41–43) and the GAID 2025 (Article 45 and Schedule 5)
allow personal data to leave Nigeria only on one of these grounds:

1. the destination has an **adequate** level of protection (by NDPC decision or by
   assessment against the GAID's factors);
2. a **transfer instrument** (standard contractual clauses, binding corporate rules or a
   similar instrument) approved by the NDPC; or
3. a listed **derogation**, such as informed consent to the specific transfer or necessity
   for a contract. These suit occasional transfers, not a service built on routine
   transfers.

Commentary on the GAID says the NDPC had not yet published its own standard transfer
instrument. The lawyer needs to say what is accepted today.

## Options

| Option                                                                                           | Storage      | Gemini processing                        | Transfer still happens?              | Cost of switching                                                     |
| :----------------------------------------------------------------------------------------------- | :----------- | :--------------------------------------- | :----------------------------------- | :-------------------------------------------------------------------- |
| **A. Stay as is**                                                                                | Belgium (EU) | Not controlled (Developer API)           | Yes: EU and wherever Gemini runs     | None                                                                  |
| **B. Storage + DB in Johannesburg, Gemini via Vertex AI in a region with a residency guarantee** | South Africa | Pinned region (e.g. EU)                  | Yes: South Africa and EU, both named | Move bucket, set up Cloud SQL in `africa-south1`, switch to Vertex AI |
| **C. Everything in the EU via Vertex AI (`europe-west1`)**                                       | Belgium (EU) | Belgium (EU), with a residency guarantee | Yes: EU only, one destination        | Switch to Vertex AI; Cloud SQL in `europe-west1`                      |

**Recommendation: C**, unless Wheelers or its regulator prefers data on the African
continent. It names one destination whose law (GDPR) is the easiest to argue adequate under
the GAID factors. It makes Gemini processing controllable under Google Cloud's data
processing terms instead of the Developer API terms. It is also the smallest change:
storage stays where it is and task 3's database goes in the same region.

B keeps data at rest closer to home, but it still sends every image out of Africa for
reading and splits the data across two destinations.

Whichever is chosen, task 3 (Cloud SQL) must be created in the same storage region.

## To write down once decided

- Destination country or countries, and the services in each (storage, database, Gemini,
  logging, Cloud Build).
- The ground used (adequacy assessment or approved instrument), with the instrument
  attached to the DPA as an annex.
- Google's data processing terms (Cloud Data Processing Addendum) as the sub-processor
  contract.
- Any NDPC filing or approval required, and its date.
