# Prompt for Comms Utility: receive declined transactions from Charge Central

Paste everything below the line into Claude Code, opened in the **Comms Utility** project.

---

We are integrating **Comms Utility** (this project) with a sister app, **Charge Central** (VNP Charge Central). Charge Central charges virtual cards for OTA reservations. When a charge is **Declined** or **Failed**, an admin there clicks **"Send to Comms & archive"**. Those transactions must arrive here as a new batch, so the comms team can follow up with the property.

Charge Central is already built and calls the API described below. Implement the Comms side so the contract matches exactly. Read `services/masterTemplate.js`, `services/commsExcelService.js`, `services/fileService.js`, `models/UploadedFile.js`, `models/CaseRecord.js`, `middleware/authMiddleware.js`, `routes/externalAuthRoutes.js` and `server.js` before you start. Follow this project's existing conventions for stack, folder layout, naming, visuals, micro-interactions, toasts, modals, table features and light/dark mode.

## 1. Authentication (reuse what exists)

Charge Central authenticates the way the Access Portal does:

1. It calls `POST /api/external-auth/generate-token` with `Authorization: Bearer <JWT_COMMUNICATION_SECRET>`, where the secret is this app's existing secret. It reads `token` from the response (`{ token, expiresIn }`) and caches it for about 10 minutes.
2. It calls the integration endpoint with `Authorization: Bearer <service token>`. If it gets a `401`, it fetches a new token once and retries.

Protect the new route with the existing `requireServiceToken` middleware. Do not add a new secret.

## 2. The inbound endpoint

`POST /api/integrations/charge-central/batches`

**Body size:** the payload embeds an `.xlsx` file as base64, so it can be several MB. `server.js` currently has a global `app.use(express.json())`, which has a 100kb default limit. Mount the integration router with its own parser **before** the global one, for example `app.use('/api/integrations', express.json({ limit: '25mb' }), integrationRoutes)`. Alternatively, raise the limit for this path only. Do not raise it globally.

**Request headers:**
- `Authorization: Bearer <service token>`
- `Content-Type: application/json`
- `Idempotency-Key: cc-<epoch ms>-<row count>`. If you have already processed a request with the same key, return the stored receipt and do not create a second batch.

**Request body:**

```json
{
  "source": "Charge Central",
  "batch_name": "Sent from Charge Central · 2026-11-30 14:05 UTC",
  "sent_at": "2026-11-30T14:05:12.345Z",
  "sent_by": { "id": "…", "name": "Jane Admin", "email": "jane@…" },
  "count": 12,
  "file": {
    "name": "charge-central-declined-2026-11-30-14-05-12.xlsx",
    "sheet": "COMMS Master Template",
    "content_base64": "UEsDB…"
  },
  "transactions": [
    {
      "charge_id": "6b0d…",
      "sheet_row": 2,
      "reservation_id": "2600003699",
      "ota_id": "20899302",
      "property_name": "Harborview Suites Boston",
      "guest_name": "…",
      "amount_to_charge": 1420.5,
      "currency": "USD",
      "charge_status": "Declined",
      "processor": "Stripe",
      "processor_response": "do_not_honor",
      "charged_at": "2026-11-29T10:00:00.000Z"
    }
  ]
}
```

**The file:**
- It is a full **master template** workbook. The sheet is named `COMMS Master Template`, header row 1, with the same 146-column layout and blank spacer columns as the template this app now parses.
- `isMasterHeaderRow` / `resolveMasterHeaders` already recognise it. All `REQUIRED_HEADERS` are present.
- `transactions[i]` describes sheet row `transactions[i].sheet_row`, so `transactions[0]` is row 2.
- Charge Central's own result is in the `PROCESSING STATUS` column (Declined / Failed). It is also in `transactions[].charge_status`.
- The master `Status` column carries whatever comms status the original file had, which is usually blank.

**What to do:**
1. Decode the file and run it through the **existing** upload and parse pipeline, the same path a manual master-template upload takes: `validateBuffer` → S3 upload → `UploadedFile` → `startParse`/`runParse` → `CaseRecord`s. Do not write a second parser. If the pipeline needs a "who uploaded" user, refactor it to take parameters (`source`, `uploaded_by`, display name) rather than duplicating it.
2. Create the batch (`UploadedFile`) with these fields:
   - `original_name` = `batch_name` from the payload, `Sent from Charge Central · <date> <time> UTC`. Batches must show this name with its timestamp and the date sent.
   - `source: 'charge_central'`. Add it to the `source` enum. The Batches list must show these batches, unlike `'manual'`, which stays hidden. Show a small "Charge Central" tag or chip on those rows.
   - `template_type: 'MASTER'`.
   - `uploaded_by`: this field is currently required, but a service token has no user. Make it optional for `source: 'charge_central'`, or use a dedicated system user. Store `sent_by` as `external_sender: { name, email, id }` and show "Sent by Jane Admin (Charge Central)" wherever the uploader is shown.
   - `external_ref: { system: 'charge_central', idempotency_key, sent_at, count }`.
3. Status of the created cases: every case from Charge Central starts as **`Declined`**. It is already a built-in status and part of `QUEUE_STATUSES`, so it lands in the manager's assignment queue. This applies even when the master `Status` column has some other value. Keep Charge Central's `charge_status` / `processor_response` on the case, for example in `extra.charge_central = { charge_id, charge_status, processor, processor_response, charged_at }`. Then the case details can show "Declined by Stripe: do_not_honor".
4. Duplicates: follow this app's existing duplicate rule for master uploads. Report how many rows were skipped.
5. Respond **201** once the batch and its rows are created. Wait for the parse to finish so the counts are real; batches from Charge Central are small. If the parse is asynchronous in this codebase, wait for it with a sensible timeout. Response body:

```json
{
  "batch_id": "<UploadedFile _id>",
  "batch_name": "Sent from Charge Central · 2026-11-30 14:05 UTC",
  "received": 12,
  "created": 11,
  "duplicates": 1,
  "rejected": 0
}
```

Charge Central archives its rows only after a 2xx response. On any error, return a non-2xx response with `{ "error": "human readable message" }` and roll back anything half-created, so a retry is clean. Charge Central shows `error` to the admin.

## 3. A "From Charge Central" tracking section

Add a sidebar entry and page, **From Charge Central**, in the same style as the existing pages. It is visible to every role that can see Batches.

- At the top are stat cards: batches received, transactions received, received this week, and the latest arrival.
- Below that is a table of everything received from Charge Central, one row per **transaction**. Columns: received at, batch name, sent by, Reservation ID, Property, OTA ID, guest, amount and currency, charge status, processor and response, the current comms status of the created case, and the assignee.
  - It needs the app's usual global table features: search, column filters, sort, zoom, freeze and export.
  - Clicking a row opens the case. Clicking the batch name opens the batch.
- Add a **Batches** toggle or tab that groups the same data by batch: name, sent at, sent by, received / created / duplicates.
- Back it with an `IntegrationReceipt` (or similar) collection, written by the endpoint above. Each receipt stores the batch id, idempotency key, sender, counts, and the per-transaction manifest with the created `CaseRecord` ids.

## 4. "New from Charge Central" modal on reload

When a signed-in user loads or reloads the app on any page, show a modal if Charge Central has sent transactions since they last acknowledged.

- Example text: "12 new transactions from Charge Central". List the new batches with their time, sender and count.
- Buttons: **View** goes to the From Charge Central page, filtered to the new ones. **Dismiss** closes the modal.
- Both buttons mark everything up to now as seen **for that user**. Store a per-user `charge_central_seen_at` (or a seen receipt id) on the server, not in `localStorage`, so it follows the user across devices.
- Add `GET /api/integrations/charge-central/unseen` and `POST /api/integrations/charge-central/seen`. Both use normal user auth, not the service token.
- The modal does not show again for the same batches, and it does not show on the login page or on pages that are open without a session.
- Add a sidebar badge on "From Charge Central" with the unseen count, using the existing badge pattern.
- Optionally, also create a normal in-app notification through the existing notification system.

## 5. Docs and tests

- Add the endpoint to the API docs (OpenAPI) if this project has them, and mention it in the README.
- Add a test that posts a small master-template workbook through the endpoint with a service token. It should assert:
  - the batch name and source;
  - the cases are created with status Declined;
  - duplicate handling;
  - idempotency, where the same key creates no second batch;
  - a `401` without a token.
- Do not touch real S3 or the real database in tests.

No new environment variables are needed on this side. The endpoint uses the existing `JWT_COMMUNICATION_SECRET` and `JWT_SECRET`. Report back the final endpoint URL and anything in the contract you had to change.
