# Result services and staff workspace

The landing page and student workspace link to result token information for NECO, WAEC, NABTEB and NBAIS, and to result checking options for WAEC, NECO, NABTEB, JAMB and NBAIS. The result checking page displays the supplied sample card images for WAEC, NECO, NABTEB and NBAIS. The JAMB page accepts requests for K-Tech's documented manual JAMB services and links to the official e-Facility portal.

The student VTU area loads K-Tech data plans and accepts airtime and data requests. JAMB requests use the K-Tech manual identity request endpoint. Orders stay in `AWAITING_PAYMENT` until a staff member records a verified payment reference in `/board` > **Service orders**. K-Tech fulfilment starts after that review. The staff screen must be used only after independently checking the payment.

## K-Tech integration

The provider adapter follows [K-Tech's partner API documentation](https://k-tech.com.ng/partner-docs). Set `KTECH_API_KEY` on the Railway API service. `KTECH_FULFILLMENT_ENABLED` defaults to `false`. Staff can collect and review requests while it is false. Set it to `true` only when the partner wallet has funds and the payment review process is ready. The API key stays on Railway and never goes to Cloudflare Pages.

The partner documentation does not list exam PIN or electricity endpoints. Those catalogue cards stay visible as coming soon until K-Tech provides the matching endpoints, fields and pricing. PIN prices in the portal editor are display-only.

Data-plan price and shape are read from K-Tech. JAMB prices are not listed in the docs, so the current request flow does not display an invented price. JAMB requests can remain pending while K-Tech processes them. The status refresh route checks K-Tech's documented transaction or JAMB request status endpoints.

## Admin workspace

Open `/board` on the frontend after deploying. The board workspace has its own page and has no link in the student sidebar or public footer. Sign in with an existing staff account to validate and save question imports or review service orders. The import screen supports CSV and XLSX files up to 10 MB, with optional publishing after validation. Portal content editing and deployment are described in [Control panel](CONTROL_PANEL.md).

The existing import API handles staff permissions. See [Import format](IMPORT_FORMAT.md) for the supported columns.
