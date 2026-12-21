# Result services and staff workspace

The landing page and student workspace link to result token information for NECO, WAEC, NABTEB and NBAIS, and to result checking options for WAEC, NECO, NABTEB, JAMB and NBAIS. The result checking page displays the supplied sample card images for WAEC, NECO, NABTEB and NBAIS. The JAMB page accepts requests for K-Tech's documented manual JAMB services and links to the official e-Facility portal.

The student VTU area loads K-Tech data plans and sends airtime and data purchases directly to K-Tech. JAMB requests go directly to K-Tech's manual identity request endpoint. These requests debit the K-Tech partner wallet and may return as pending. Students can view and refresh their order status. Staff can monitor orders in `/board` > **Service orders**.

## K-Tech integration

The provider adapter follows [K-Tech's partner API documentation](https://k-tech.com.ng/partner-docs). Set `KTECH_API_KEY` on the Railway API service. The API key stays on Railway and never goes to Cloudflare Pages. Each submitted airtime, data or JAMB request is sent to K-Tech immediately and can debit its partner wallet.

K-Tech's latest documentation now includes result checking tokens. The exact endpoint, request fields and response format still need to be mapped into the PIN card flow. Electricity endpoints remain undocumented in the material reviewed here. PIN prices in the portal editor remain display-only until connected to provider pricing.

Data-plan price and shape are read from K-Tech. JAMB prices are not listed in the docs, so the current request flow does not display an invented price. JAMB requests can remain pending while K-Tech processes them. The status refresh route checks K-Tech's documented transaction or JAMB request status endpoints.

## Admin workspace

Open `/board` on the frontend after deploying. The board workspace has its own page and has no link in the student sidebar or public footer. Sign in with an existing staff account to validate and save question imports or review service orders. The import screen supports CSV and XLSX files up to 10 MB, with optional publishing after validation. Portal content editing and deployment are described in [Control panel](CONTROL_PANEL.md).

The existing import API handles staff permissions. See [Import format](IMPORT_FORMAT.md) for the supported columns.
