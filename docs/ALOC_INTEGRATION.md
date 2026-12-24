# ALOC question-content integration

ALOC is integrated as a server-side question source, not as a student-side API call. The ALOC key stays on Railway and is never sent to the Cloudflare frontend.

## Configure

```text
ALOC_API_KEY=aloc_live_...
ALOC_API_BASE_URL=https://dev.aloc.com.ng/api/v1
```

The adapter uses ALOC's `X-API-Key` header, the `/questions` endpoint and its `data/pagination/meta` response envelope. At least one of `subject`, `examType` or `year` is required, and the returned cursor is passed deliberately for the next page.

## Admin endpoints

These endpoints require an `ADMIN` or `EDITOR` with `questions.import` permission:

```text
GET  /v1/admin/aloc/questions?examType=jamb&subject=mathematics&year=2019&limit=15
POST /v1/admin/aloc/import
```

Staff can use the same flow from **AdminJS → ALOC question import** at
`/admin/pages/aloc-import`. Preview is read-only; **Import this page** is the
only action that writes to the local question bank, and publish is unchecked by
default.

Example import body:

```json
{
  "examType": "jamb",
  "subject": "mathematics",
  "year": 2019,
  "limit": 15,
  "commit": true,
  "publish": false,
  "strict": true
}
```

The import endpoint maps ALOC's options and correct answer to the existing question-import pipeline. It preserves local fingerprint/idempotency rules, creates an `ImportBatch`, stores `ALOC` as the source, and leaves questions as `DRAFT` by default. Use `pagination.nextCursor` to import the next page deliberately; this prevents accidental credit-heavy dataset scraping.

ALOC L1 requests return raw questions and consume credits. Topic/difficulty filters and explanation/intelligence layers are tiered by ALOC, so this integration does not assume paid layers. Historical content is the default (`contentSource=historical`).
