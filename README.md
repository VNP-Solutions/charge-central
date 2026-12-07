# VNP Charge Central

Charging console for card transactions. Same stack, structure and look as the VNP Comms Console (Express 5 + MongoDB/Mongoose + vanilla JS pages, S3 for files, OTP sign-in, VNP Access Portal contract v2, light/dark themes).

## The flow

1. **Batches** (Admin): **Upload batch** with a file in the *Charge Utility master template* (146 columns — download it from Batches or Settings). The upload is refused if a required column is missing, or if any row has a blank **Reservation ID, OTA ID, Card Number, Expiry date or CVV**. Every other column can be blank. A blank *Processing Status* becomes **Ready to Charge**. A Reservation ID already in **Success** is skipped as a duplicate; Declined/Failed and History never block a re-upload. A refused file, and every skipped row, is listed with its reason under **Batches → Errors & exceptions** (downloadable).
2. **Charging Backlog** (Admin): unassigned Ready to Charge rows. Select rows, then use **Assign** or **Assign to me**. Each assignee gets one notification per assignment.
3. **Chargebook** (everyone): your assigned rows, with tabs for *Ready to Charge* / *Sent to Processor*. You can charge them two ways:
   - **Charge in bulk**: choose the scope (everything, some batches, or the selected rows), then pick a processor. You download that processor's child-template file and the rows move to **Sent to Processor**, with the processor and timestamp recorded. After charging, **Upload results** with the processor's file. Rows are matched on Reservation ID and the result column is read and classified. You review the changes, then rows become **Success / Declined**.
   - **Charge individually** (`/charge-run`): a guided run, one transaction at a time, ordered by property. It shows Amount to Charge vs Safe To Charge Now, has copy buttons, and lets you pick the processor. You mark each one **Success / Failed** (it skips Sent to Processor). It reminds you whenever the property changes, and shows counters, a streak, milestones at 25/50/75% and a summary at the end. The run is saved on the server, so it resumes from the Chargebook banner, after sign-out, or on another device.
4. **Results**: **Success** (charged, awaiting admin review), **Declined** (Declined + Failed) and **History** — the archive. On Success, an admin uses **Export & send to History**: the selected (or filtered) rows download and move to History. On Declined, an admin either **Export & archive** (download, then move to History) or **Send to Comms & archive**: the rows go to Comms Utility as one master-template batch named *Sent from Charge Central · date time*, and move to History only once Comms accepts them (if Comms is unreachable nothing changes). History shows when and by whom each row was archived and sent to Comms. **Dashboard** (Admin, top of the sidebar): backlog, outcomes per day, processors, leaderboard, workload.

## Processor DB

Which processors have an account for which property (seeded from `data/processor-db-initial.xlsx` on first start; admins replace it by uploading the same format, or change one status inline). A transaction's **OTA ID** is matched to the **Property Identifier** (or Hotel ID). Statuses: **Active**, **Requested**, **Closed**, or blank = **Not created**.

Only Active processors can charge: tables show an *Active Processors* column (filterable) and a *Chargeable only* toggle (on by default in the Chargebook and Backlog); the bulk processor picker shows how many rows each processor can take and disables the ones with none (rows it can't take stay Ready to Charge); the individual run only lets you pick processors Active for that property. Transactions with no Active processor are held back from charging until one is set up.

## Master template fields

The template follows *NEW MASTER TEMPALTE UPDATE WITH EXAMPLES.xlsx* exactly (spacer columns and the seven repeated *Transaction* groups included; repeated headers are told apart by position). Older 60-column batches still upload. Admins add columns in **Settings → Master template fields** (display name, field name auto-generated, and a type: text, long text, ID/code, number, whole number, amount, percentage, date, date & time, date-or-text, email, phone, URL, yes/no, card number, card expiry). Custom fields join the template download, are parsed on upload and appear in every table, export, form and processor mapping.

Table features (filters, sort, freeze, zoom, column drag/resize/hide, inline editing, custom dropdowns, bulk bar, export with column picker, bulk-edit spreadsheet) come from `public/dataset/dataset.js`, the comms table engine reconfigured for the master template.

## Processors / child templates

Settings → Processors. Stripe, Airwallex, Adyen and Kurv are seeded on start, mapped column by column as in the master file's *Master Template* tab. To add a processor, enter its name and upload its child template. Columns are matched to master fields automatically and every mapping can be changed. Each processor also has settings for expiry format, date format, card-number format and an optional result column. Missing data exports blank.

## Roles

`admin`: everything. `member`: Chargebook, Transactions, History, Declined. Members can only change transactions assigned to them, and they can't assign.

## Run it

```bash
cp .env.example .env      # fill in DB, JWT secret, S3, SMTP, Access Portal
npm install
npm run dev               # http://localhost:3000
```

Tests: `npm test` runs the template/mapping tests against the real xlsx files in the repo root. To also run the full flow test, set `TEST_DATABASE_URI` to a **throwaway** database (it gets dropped), e.g. `TEST_DATABASE_URI=mongodb://127.0.0.1:27017/charge_test npm test`.

API docs: `/api/docs`.

## Where things are

| | |
|---|---|
| `services/chargeTemplate.js` | Master-template columns, statuses, parsing/validation, value coercion |
| `services/chargeService.js` | Views, filters, stats, analytics, workflow updates, bulk edit |
| `services/chargingService.js` | Bulk export, results reconciliation, individual runs |
| `services/processorService.js` | Processors, built-in mappings, auto-mapping, processor files |
| `services/processorDbService.js` | Processor DB import, statuses, the lookups that gate charging |
| `services/masterFieldService.js` | Custom master-template fields |
| `public/processor-db/` | The Processor DB status board |
| `public/charging/` | Chargebook charging modals + resume banner |
| `public/charge-run/` | The guided individual charging page |
