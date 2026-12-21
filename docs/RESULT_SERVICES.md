# Result services and staff workspace

The landing page and student workspace link to result token information for NECO, WAEC and NABTEB, and to result checking options for WAEC, NECO, NABTEB, JAMB and NBAIS. The result checking page displays the supplied sample card images for WAEC, NECO, NABTEB and NBAIS. The JAMB services page links to the official e-Facility portal.

The current pages open the exam boards’ official sites. K-Tech purchasing and result retrieval are not connected. No prices or successful purchases are simulated.

## K-Tech integration

To connect the provider, obtain the K-Tech API documentation, including the service catalogue, supported request fields, pricing, response examples, transaction statuses and reconciliation instructions. Share the documentation URL or a redacted example. Do not put API credentials in source control or in the frontend.

## Admin workspace

Open `/board` on the frontend after deploying. The board workspace has its own page and has no link in the student sidebar or public footer. Sign in with an existing staff account to validate and save question imports. The import screen supports CSV and XLSX files up to 10 MB, with optional publishing after validation. Portal content editing and deployment are described in [Control panel](CONTROL_PANEL.md).

The existing import API handles staff permissions. See [Import format](IMPORT_FORMAT.md) for the supported columns.
