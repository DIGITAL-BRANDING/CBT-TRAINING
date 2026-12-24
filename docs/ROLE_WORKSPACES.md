# Kindness One role workspaces

Public registration now asks which kind of account a person needs. The selected account type is stored in the existing `User.role` field and determines the first workspace after sign-up or sign-in.

| Account | First dashboard | Main responsibilities |
|---|---|---|
| Student | `/board#/overview` | Exam practice, past questions, Science Class resources, progress, books/news, exam PINs, result checking, JAMB services, VTU and wallet |
| Teacher | `/board#/teacher-dashboard` | Build a reviewed teacher profile, upload an ID/certificate, receive lesson requests, accept/decline students, follow paid lessons and view earnings; teachers can also use the exam and commerce services |
| Business owner / Reseller (Agent) | `/board#/agent-dashboard` | Fund a KatPay wallet, buy exam PINs, submit result/JAMB/VTU orders and track fulfilment for customers; the dashboard is ready for future reseller pricing and commissions |
| Parent / Guardian | `/board#/overview` | Use the student workspace to support a learner, review learning resources and access the same service hub; guardian-specific progress linking can be added when a consent flow is approved |

`EDITOR` and `ADMIN` remain staff roles. They are not available in public sign-up and continue to use AdminJS at `/admin`.

## Service boundaries

- Students own their exam sessions, answers, purchases and wallet.
- Teachers own their teaching profile and can manage only their own lesson requests. Approval and disputes remain administrator-controlled.
- Agents can place the same provider-backed service orders as students, but their dashboard is separated so reseller pricing, customer records and commissions can be introduced without mixing them into student progress.
- Guardians do not automatically see another user’s account. A future parent/learner link must use explicit consent and backend scoping before progress is shared.

## Migration

The role values are added by `apps/api/prisma/migrations/20261224110000_role_based_accounts`. Railway applies it automatically through `prisma migrate deploy`.
