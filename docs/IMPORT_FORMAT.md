# Question import format

Upload a `.csv` (UTF-8) or `.xlsx` (first sheet) to `POST /v1/admin/import/questions` (multipart field `file`). Download a template from `GET /v1/admin/import/template`. A ready example is `apps/api/sample/jamb-sample-questions.csv` (and `.xlsx`).

Row 1 is the header. Header names are case-insensitive; spaces and dashes become underscores (`Option A` = `option_a`). Maximum 5,000 rows and 10 MB per file.

## Columns

| Column | Required | Notes |
|---|---|---|
| `exam_body` | yes | `JAMB`, `WAEC` or `NECO` |
| `subject` | yes | Subject **code** (`MTH`) or **name** (`Mathematics`) as seeded for that exam body. Unknown subjects are rejected, never created |
| `question` | yes | At least 5 characters |
| `option_a`, `option_b` | yes | Minimum two options |
| `option_c`, `option_d`, `option_e` | no | Fill in order, no gaps |
| `correct` | yes | One letter `A`–`E`, pointing to a filled option |
| `topic` | no | Created automatically per subject if new |
| `year` | no | Past-question year, 1978 to next year |
| `type` | no | Only `mcq` for now |
| `explanation` | no | Shown in practice feedback and result review |
| `difficulty` | no | `easy`, `medium` (default) or `hard` |
| `image_url` | no | `http(s)://` or `/` path |
| `external_id` | no | Your own reference, stored as-is |
| `source` | no | Provenance, e.g. a licence or author |

## How the import behaves

- **Dry run by default.** Without `?commit=true` nothing is written; you get a full report.
- **Per-row errors.** The response lists `{ row, messages[] }` using file row numbers (header = row 1). Valid rows are still saved on commit unless `?strict=true` (then nothing is saved if any row is invalid).
- **Idempotent.** A question's identity is a fingerprint of `exam_body + subject + year + normalised question text`. Re-importing the same file updates existing questions instead of duplicating them. Duplicates inside one file are reported.
- **Draft vs live.** New questions are `DRAFT` unless `?publish=true`. Publish individually with `PATCH /v1/admin/questions/:id/status`.
- **Audit.** Every committed import writes an `ImportBatch` row (who, file, counts, first 200 errors).

## Example response

```json
{
  "committed": false,
  "reason": "dry run (add ?commit=true to save)",
  "total": 20, "valid": 19, "failed": 1, "created": 0, "updated": 0,
  "errors": [{ "row": 7, "messages": ["correct \"E\" points to an empty option"] }],
  "errorsTruncated": false
}
```
