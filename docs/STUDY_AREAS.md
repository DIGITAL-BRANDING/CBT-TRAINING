# WAEC and NECO study areas

The student can choose Science, Arts & Humanities, Commerce & Business, Technical, or Vocational & Trade in Practice and the Question bank. General subjects appear in each area. A subject can belong to more than one area. All subjects remains available for cross-area choices, and unclassified subjects appear under Other subjects.

The selection is a study preference saved on the device for each board. It does not restrict official examination registration or change JAMB rules. The catalogue groups are learning aids based on the [WAEC Nigeria subject groups](https://waecnigeria.org/faq?page=0), [NERDC curriculum notice](https://www.nerdc.org.ng/Doc/NERDC-approved-subjects-notice.pdf) and [NECO SSCE Internal guide](https://neco.gov.ng/SSCE%20Internal%20User%20Guide.pdf). Subject availability can vary by school, examination series and year.

## Deployment

Deploy the Railway API first. Its existing startup command applies the new Prisma migration. Then deploy the Cloudflare frontend. The migration adds study-area metadata and missing catalogue subjects while preserving existing subject IDs, questions and sessions. There is no need to rerun the main seed.

## Questions

The migration does not create examination questions. The picker shows published question counts and marks empty subjects as unavailable for sessions. Import and publish questions for the appropriate board and subject using the existing [import format](IMPORT_FORMAT.md).

For a small demonstration bank, the optional command below adds one original starter question per supported subject that has no published questions. It leaves existing published questions and existing starter records unchanged. Starter items are labelled in the question bank and session view.

```bash
cd apps/api
npm ci
npm run prisma:generate
npm run db:seed:study
```

Run this from a development checkout with the intended database connection configured. It writes published records to that database. Use it only if you want the demonstration questions there. It does not supply a full past-question bank.
