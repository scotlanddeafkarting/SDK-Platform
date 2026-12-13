# SDK Financial Management

**System:** SDK Website & Member Portal → Staff Portal → Financial Management
**Status:** Google Sheets ledger built and tested against a simulated Google API. **Not connected** until you complete the setup below and press **Test connection**.

---

## 1. Who can see what (enforced on the server)

| Role | Access |
| --- | --- |
| **Treasurer** | Full: add/edit records, invoices, budgets, run the Google Sheets sync, resolve conflicts, export. |
| **Chairperson, Trustees** | Read-only oversight: overview, transactions, invoices, budgets, reports, CSV export. |
| **Fixture & Event Officer** | **Event Payments** page only: who has paid for each event. **No amounts**, no other records. |
| **SDK Members** | **My Payments** in the portal: only their own payments, invoices and receipts. |
| Secretary, Safeguarding Officer, Captains, Guests | No finance access unless the Treasurer role (or `finance.read`) is given to them. |
| **Platform Administrator** | **No automatic finance access** (technical role). Give the Treasurer role if needed. |

Permissions used: `finance.manage`, `finance.read`, `finance.events.read`.
On first start, a one-off database update adds `finance.events.read` to Fixture & Event Officer and removes finance access from Platform Administrator. It is written to the Audit Log.

**Localhost developer preview:** when running `npm run dev` on `localhost` and your Discord ID is in `PLATFORM_ADMIN_DISCORD_IDS`, you get full finance access for testing. An amber banner shows this. It never applies in production.

## 2. Features

- **Transactions:** income and expenditure, membership (new/renewal), event fees, outstanding payments. Filters by financial year, type, status, category, text search.
- **Receipts:** created automatically (`R-YYYY-00001`) for every **paid income** record. Printable / save as PDF.
- **Invoices:** draft → issued → paid (creates exactly one income record + receipt) or void. Overdue shown automatically.
- **Budgets:** planned amount per category per financial year; budget vs actual on the overview.
- **Reports / CSV export:** all transactions, outstanding payments, income & expenditure by category. Excel-safe (formula injection blocked).
- **Audit log:** every create, edit, status change, budget change, export, sync and conflict decision is recorded with who, when, before and after values. Audit entries cannot be edited or deleted through the app. Finance details are hidden in the general Audit Logs page from staff without finance access.
- **Records are never deleted** — set the status to **Void**.
- **No bank account numbers or card details are stored anywhere.**

## 3. Google Sheets setup (about 15 minutes)

### Step 1 — Create the spreadsheet
1. Go to <https://sheets.google.com> with the SDK Google account and create a new blank spreadsheet, e.g. **"SDK Finance Ledger"**.
2. Copy its ID from the address bar: `docs.google.com/spreadsheets/d/`**`THIS-LONG-ID`**`/edit`.

### Step 2 — Create a Google Cloud project and turn on the Sheets API
1. Go to <https://console.cloud.google.com> → project menu → **New project** → name it `sdk-platform` → **Create**.
2. **APIs & Services → Library** → search **Google Sheets API** → **Enable**.

### Step 3 — Create a service account and key
1. **APIs & Services → Credentials → Create credentials → Service account**. Name: `sdk-finance-ledger`. Skip the optional role steps → **Done**.
2. Open the new service account → **Keys → Add key → Create new key → JSON → Create**. A `.json` file downloads.
3. **Keep this file secret.** Never put it in GitHub, Discord or WhatsApp. Delete it after Step 5.

> If Google shows "Service account key creation is disabled", your Google organisation blocks keys. Ask me and we will use an alternative method.

### Step 4 — Share the spreadsheet with the service account
1. Open the JSON file in Notepad and copy the `client_email` value (ends in `.iam.gserviceaccount.com`).
2. In the spreadsheet: **Share** → paste that email → **Editor** → untick "Notify people" → **Share**.

### Step 5 — Add the settings to `apps/website/.env`
```
GOOGLE_SHEETS_ENABLED=true
GOOGLE_SHEETS_SPREADSHEET_ID=the-long-id-from-step-1
GOOGLE_SHEETS_TAB=SDK Transactions
GOOGLE_SERVICE_ACCOUNT_EMAIL=the-client_email-value
GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY="the-private_key-value-exactly-as-in-the-file"
```
Copy `private_key` **exactly**, including `-----BEGIN PRIVATE KEY-----`, the `\n` characters and the quotes, on **one line**.

### Step 6 — Test
1. Restart: `Ctrl + C`, then `npm run dev`.
2. Staff View → **Financial Management → Google Sheet** → **Test connection**.
3. Only when this succeeds does the status show **Connected**. The website creates the **SDK Transactions** tab with the column headings.
4. Press **Sync now**.

## 4. How the sync works

- Column A (**ID**, e.g. `FIN-2026-00012`) links each row to the website. Rows are matched by ID and **never duplicated**.
- **Website → Sheet:** new and edited records are written to the Sheet.
- **Sheet → website:** the Treasurer can type a new row in the Sheet with column A **empty**. On the next sync it is checked, imported once, and given an ID.
  Required columns: Date (`YYYY-MM-DD`), Type (`income`/`expense`), Category (e.g. `event_fee`, `venue_booking`), Description, Amount (e.g. `25.00`). Optional: Status (`paid`/`outstanding`/`refunded`/`void`), Method, Payer/Payee, Member Account ID, Event.
- **Edits in the Sheet** to an existing row are copied to the website (and audited) if the website record has not changed since the last sync.
- **Conflicts:** if a record changed on **both** sides since the last sync, nothing is overwritten. It appears under **Google Sheet → Needs review**, and the Treasurer chooses **Keep website** or **Keep Sheet**.
- Invalid rows (bad date, unknown category, etc.) are **not imported** and appear under Needs review with the reason.
- Values are written as plain text (`RAW`), so nothing typed in the Sheet can run as a formula on the website.
- Only one sync runs at a time.
- Sync is manual (**Sync now**) for now, so the Treasurer is always in control.

## 4b. Treasurer layout (SDK uses this)

Set `GOOGLE_SHEETS_LAYOUT=treasurer` and `GOOGLE_SHEETS_TAB=Transactions` to sync with the Treasurer's own tab instead of a separate one.

- Columns **A–J stay the Treasurer's** (Date DD/MM/YYYY, Description, Category, Type Income/Expense, Amount, Payment Method, Receipt / Ref, Event, Entered By, Notes). The Summary tab keeps working.
- Column **K = SDK ID** links each row to the website. The heading is added automatically; column K must be empty.
- Category names in the Sheet: Merchandise Sales (income = sales, expense = stock purchase), Stationery, Fundraising, Membership, Membership Renewal, Event Fees, Donations, Grants, Sponsorship, Equipment, Venue Booking, Insurance, Trophies & Awards, BSL Interpreting, Software & Website, Refunds, Other Income/Expense.
- **Automatic:** saving on the website writes to the Sheet straight away; Sheet changes are picked up when Finance is opened (at most every 2 minutes) or with Sync now.
- Outstanding records stay on the website until paid. Void/refunded records show as `[VOID] …` with £0.
- Values are written as USER_ENTERED so amounts are numbers for the Summary formulas; text starting with `= + - @` is prefixed with `'` so it can never run as a formula.

## 5. Xero (future)

Xero is prepared behind the same integration layer (`src/lib/finance/providers/`) but is **off** and makes no network requests. `FINANCE_XERO_ENABLED=true` only shows a message. When SDK approves it, it will need a Xero app (OAuth 2.0), and it will reuse the same record IDs to prevent duplicates.

## 6. Files

- `src/lib/finance/` — money & financial-year rules, permissions, models, reports, service, Google Sheets mapping and sync, providers (Google Sheets, Xero placeholder).
- `src/app/staff/finance/` — finance pages and server actions.
- `src/app/staff/event-payments/` — Fixture & Event Officer page.
- `src/app/portal/payments/` — member payments and receipts.
- `src/app/api/finance/export/` — CSV export.
- `tests/finance/` — unit and integration tests (`npm test`).

## 7. Testing

```
npm install
npm test          # 59 tests: money, financial years, CSV safety, permissions, Sheet mapping, sync decisions, Google API client
npm run typecheck
```
