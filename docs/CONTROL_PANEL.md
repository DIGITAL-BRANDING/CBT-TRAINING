# Portal control panel

Open `/board` on the frontend to use the control panel. It includes sections for the landing page, exam card descriptions, the popular subject directory, question imports, result services, the student dashboard and portal settings.

## Edit and preview

1. Select a section and edit its fields. The subject directory links to existing exam subjects. Adding a directory entry does not create a subject in the database.
2. Select **Save draft** to keep the configuration in the current browser. Select **Preview** to open the landing page with that draft. The dashboard section also offers a dashboard preview.
3. Select **Export for deployment** to download `portal-content.json`.
4. Replace `apps/web/src/portal-content.json` with the exported file, then build and deploy the frontend to Cloudflare. Visitors receive the new configuration with the deployment.

Drafts and previews are local to the browser. The panel does not publish configuration directly to the server. Use **Import a portal configuration** in Portal settings to load an exported file into the editor.

## Questions and services

Question imports use the existing API and support CSV and XLSX validation and saving. See [Import format](IMPORT_FORMAT.md).

The PIN price fields on the Board are display/content fields. Live K-Tech services, VTU and result-token orders are handled by the API service and charged through the student wallet. Wallet funding and payouts use KatPay on the API; keep provider keys out of the Cloudflare frontend. Use the AdminJS **Operational reports** page for money and service reconciliation rather than editing transactions in the Board.
