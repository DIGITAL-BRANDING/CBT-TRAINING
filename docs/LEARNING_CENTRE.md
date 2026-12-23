# Learning centre

| Feature | Student page | Staff (`/board`) | Who can manage |
|---|---|---|---|
| Student help desk (result checking, applications) | `#/help` | Help requests | Admin and editor handle requests; admin sets services and prices |
| Teachers and extra lessons | `#/teachers` | Teachers | Admin only |
| Books & novels | `#/library` | Library | Admin and editor |
| Education news | `#/news` | Education news | Admin and editor |
| Profit and pricing | — | Profit & pricing | Admin only |

## Deploying

1. **Back up the database first.**
2. Deploy the API, then run `npm run prisma:deploy` from `apps/api`. The migration `20261222130000_learning_centre` only adds tables and one wallet transaction type. It also turns on Row Level Security for the new tables and for `Wallet`, `WalletTransaction` and `ServiceOrder`, which did not have it before.
3. Deploy the web app.
4. In `/board`, set **Profit & pricing**, then give each help service a price and switch it on. They start switched off.

No new environment variables are needed.

## How money moves

All amounts are in kobo and every payment comes from the student's wallet.

- **Help requests:** held on submission, finalised when staff mark the request completed, refunded when rejected.
- **Lessons:** student requests, teacher accepts, student pays (held). The student confirms and the teacher's wallet is credited minus commission. The teacher can refund. The student can report a problem, and an admin then pays or refunds. If a student never confirms, an admin can release the payment.
- **Books:** charged once per book per student.
- **Airtime, data and result PINs:** the admin markup is added to the supplier price. With no markup set, prices are unchanged.

## Safety and content rules

- A teacher appears only after an admin approves the profile and an uploaded ID or certificate. Editing the profile sends it back for review.
- Phone numbers are shared only after a lesson is paid. Under-18 requests require a guardian's name, phone and consent. Age is self-declared, so admins should still vet teachers carefully.
- Help requests never ask for portal passwords.
- Upload only books you wrote, are licensed to sell, or are free to share.

## Limits

- Files (up to 15 MB) are stored in the database. A large library will need object storage (for example Supabase Storage).
- Buyers can download a book's PDF; there is no copy protection.
- There are no email or SMS notifications yet; staff and users check the pages.
- Under Nigeria's data protection law (NDPA), publish a privacy notice and retention period for teacher documents and request details before launch.
