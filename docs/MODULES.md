# Application modules

| Layer | Where | Holds |
| --- | --- | --- |
| Catalogue | `app.simulations` (DB, internal name) | slug, name, description, category, enabled, display order |
| Registry | `lib/apps/registry.ts` | slug → entry file, storage type |
| Module | `modules/<slug>/index.html` | Built single-file application. **Never** under `/public` |
| Sources | `modules/<slug>/source/` | Supplied originals (`SAP.html`, the earlier SAP workbook, `zoho-crm.html`, `Amazon_S4HANA.html`), unchanged |

The content route injects `window.__ACCESS__ = { id, app, api }` (and
`window.__CLASSROOM__` for HRMS storage) from the **validated session**, so a
student cannot select another application or access through the URL. Modules
report `access:exit` (user exits) and `access:ended` (server refused access) to
the host page via `postMessage`; the host accepts messages only from its own
frame and origin.

To add an application: catalogue row in a migration, module file under
`modules/<slug>/`, an entry in the registry.

## HR Management (slug `hr-remedy-hrms`)

Built by `scripts/integrate-hrms.mjs` from its supplied source (or re-worded in
place with `--refresh`): embedded login removed, storage namespaced per access
session (`hrms_v1:<access id>`, current + two most recent kept), standard
downloads, Exit hands control to the platform, third-party names removed,
neutral wording ("Reload standard employee data" etc.). Business data stays in
the student's browser — unchanged behaviour, documented limitation.

## Zoho CRM (slug `zoho-crm`)

Built by `scripts/integrate-crm.mjs` (`npm run build:crm`) from
`modules/zoho-crm/source/zoho-crm.html`: embedded sign-in and its hard-coded
credentials removed (the CRM opens directly after the platform sign-in), Sign Out
posts `access:exit` to the host, original product mark kept, neutral wording
(features that are not connected say "… for your organization"; "Clone" is
"Duplicate"). Records live in memory and reset on reload, as supplied.

## Amazon S/4HANA (slug `amazon-s4hana`)

Built by `scripts/integrate-s4hana.mjs` (`npm run build:s4hana`) from
`modules/amazon-s4hana/source/Amazon_S4HANA.html`:

* **Size:** the 8 MB embedded data set is stored gzip-compressed (base64) and
  unpacked with `DecompressionStream` before the application script starts;
  the module is about 1.9 MB, below the 4.5 MB function response limit.
* **Storage:** postings, user and preferences stay in the browser, namespaced
  `s4:<access id>:` (current + two most recently used sessions kept).
* **Logon:** the S/4HANA logon (user ID and name, no password) is kept; it only
  attributes postings to a user. The platform sign-in is the access gate.
* **Wording:** no training/simulation/practice terms; "Simulate" is "Preview";
  former disclaimers removed, the SAP trademark notice kept.

## SAP ERP (slug `sap-erp`)

Built by `scripts/build-sap-module.mjs` (`npm run build:sap`) from
`modules/sap-erp/source/SAP.html` (the current SAP application, which replaced
the earlier database-backed version on 2026-12-08):

* **Data:** the application generates its 500-record data set (vendors,
  accounting documents, purchase orders, G/L documents, 31 company codes) in the
  browser; postings are saved in the browser, namespaced `sap3:<access id>`
  (current + two most recently used sessions kept). "Reset data" restores the
  original records for the session.
* **Login:** none in the module; the platform sign-in is the access gate.
* **Wording:** no training/simulation/practice terms; "Simulate" is "Preview",
  "Simulation Run" is "Validation Run", "Practice tasks" is "Tasks". The original
  SAP logo is kept.

The server-side ERP data layer (schema `erp`, `/api/access/{id}/erp/*`,
`npm run import:sap`) remains in the repository but this module does not use it;
the registry marks SAP ERP as browser storage, so the teacher console no longer
offers a workspace reset for it.

`tests/e2e/sap-erp.spec.ts` opens the module as the content route serves it,
checks wording, opens every transaction without script errors and verifies the
per-session storage.
