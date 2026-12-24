# Architecture (summary)

- **Clients:** React + TypeScript PWA, wrapped by Capacitor (Android) and Tauri (Windows). One UI codebase.
- **API:** NestJS + Prisma + PostgreSQL. REST under `/v1`, Swagger at `/docs`.
- **Offline:** clients keep the session in IndexedDB and replay answers to `PUT /v1/sessions/:id/answers` (idempotent, latest `clientUpdatedAt` wins). `POST /v1/sessions/:id/submit` accepts a final batch.
- **Roles:** STUDENT, EDITOR (content), ADMIN, with Phase 1 data-driven permissions for sensitive API routes.
- **Identity security:** short-lived access tokens, rotating hashed refresh sessions, contact-verification records and security audit events.
- **Content pipeline:** CSV/XLSX import -> DRAFT questions -> editor review -> PUBLISHED.

Planned: Redis (caching/queues), S3-compatible storage for images/PDFs, payments, notifications, multi-tenant Centre Mode.
