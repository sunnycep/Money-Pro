# AZV Ledger

A personal income & expense tracker — accounts (cash/bank/credit/loan), transfers,
categories & subcategories, monthly budgets, reports, a calendar view, CSV export,
an optional PIN lock, and live sync + automatic daily backup to your own Google Drive.

It's a **PWA** (Progressive Web App): one web app that works on your phone (installs
to your home screen, works offline) and on your laptop browser — same data, synced
through your own Google Drive.

## 1. Host it somewhere with HTTPS

Google sign-in requires a real HTTPS origin (not a local `file://` page). Easiest
free options:

**GitHub Pages** (recommended)
1. Create a new GitHub repo, e.g. `azv-ledger`.
2. Upload every file in this folder, keeping the structure (`index.html` at the
   repo root, `css/`, `js/`, `icons/` as subfolders).
3. Repo Settings → Pages → Deploy from branch → `main` → `/ (root)`.
4. Your app will be live at `https://<your-username>.github.io/azv-ledger/`.

**Netlify / Vercel** work too — just drag-and-drop this folder in their dashboard.

## 2. Create a free Google OAuth Client ID (~5 minutes)

This lets *your* app talk to *your own* Google Drive. Nobody else can use it —
it only has permission to read/write files it creates itself, never your other
Drive files.

1. Go to https://console.cloud.google.com/ and create a new project (any name,
   e.g. "AZV Ledger").
2. **APIs & Services → Enabled APIs** → Enable **Google Drive API**.
3. **APIs & Services → OAuth consent screen**:
   - User type: **External**.
   - Fill in app name ("AZV Ledger"), your email, save through the steps.
   - Under **Test users**, add your own Google account's email address.
   - You can leave it in "Testing" status — no Google review needed for personal use.
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Under **Authorized JavaScript origins**, add the exact URL you host the app
     at, e.g. `https://your-username.github.io` (no trailing slash, no path).
   - Create it, then copy the **Client ID** (looks like `123...apps.googleusercontent.com`).
5. Open the app → **Settings** → paste the Client ID into "Google OAuth Client ID"
   → **Save Client ID** → **Connect Drive** → sign in and accept.

That's it. From then on:
- Every change you make syncs to a file called `azv-ledger-data.json` in your
  Drive (created by the app) within a few seconds, whenever the app is open.
- Once per calendar day, the app also saves a separate dated snapshot,
  `azv-ledger-backup-YYYY-MM-DD.json`, so you always have rollback points even
  if something goes wrong with the live file.
- Opening the app on your laptop pulls in whatever you last entered on your
  phone, and vice versa.

**A note on "automatic":** since this is a client-side app with no server of
its own, true syncing only happens while the app is open in a browser tab (in
the foreground, backgrounded, or running as an installed PWA). It syncs on
every change, when you switch back to the tab, and every 5 minutes as a
safety net — so in practice it stays current — but it can't push data from a
completely closed app the way a native background service could. If a device
is offline, it queues locally and syncs the next time it's opened with a
connection.

## 3. Install it on your phone / laptop

- **Android (Chrome)**: open the hosted URL → menu (⋮) → "Install app" / "Add
  to Home screen". It then opens full-screen like a normal app.
- **Laptop (Chrome/Edge)**: open the URL → click the install icon in the
  address bar (or menu → "Install AZV Ledger").
- You can also just keep it as a bookmarked browser tab — it works either way.

## Feature notes

- **Accounts**: cash, bank, credit card, or loan. Credit/loan balances can go
  negative to represent what's owed — record a payment as a transfer from
  cash/bank into the credit/loan account to bring it back up.
- **Transactions**: income, expense, or transfer between two accounts.
- **Categories**: expense and income categories with subcategories, seeded
  with sensible defaults on first run (editable — the category list lives in
  `js/seed.js` if you want to change the starting set before first use).
- **Budgets**: set a monthly limit per top-level expense category; the
  Budgets screen shows spend vs. limit with a progress bar.
- **Reports**: 6-month income/expense trend and this month's expense
  breakdown by category.
- **Calendar**: tap any day to see that day's transactions.
- **PIN lock**: optional, set in Settings. The PIN itself is never stored —
  only its SHA-256 hash, checked locally on the device.
- **CSV export**: from Settings or the Transactions screen, downloads a CSV
  of every transaction.

## Data & privacy

All your data lives in the browser's local storage (IndexedDB) on each
device, plus the JSON files in **your own** Google Drive if you connect it.
Nothing is sent to any third-party server — the only network calls this app
makes are directly to Google's APIs, using your own credentials.
