# SDK Website & Member Portal

**System:** SDK Website & Member Portal (`apps/website`) · Scotland Deaf Karting · **Drive • Communicate • Belong.**

Status: **prototype for the Board of Trustees demonstration (1 December 2026).**

| Part | Real or demo? |
| --- | --- |
| Discord sign-in (OAuth2 + state + PKCE) | **Real** |
| SDK accounts, SDK Member ID, sessions (MongoDB) | **Real** |
| Roles & permissions, role assignment, membership status changes | **Real** (server-checked, audited) |
| Audit log page, SDK Platform status checks | **Real** |
| Membership applications, events and bookings, finance, meetings, documents (staff and member pages) | **Real** (MongoDB) |
| Public Events page and home page lists | **Real**: only events with "Show on public website" on (and published), and announcements ticked for the News page |
| Member race results and standings | **Not connected yet** (shown as empty) |

There is no demo data in the code.

---

## Setup on Windows — step by step

You need **Node.js 22.12 or newer** (you have this already for the bot).

### Step 1 — Install

Open PowerShell:

```powershell
cd "F:\Scotland Deaf Karting\SDK Platform\apps\website"
npm install
```

This website has its **own** `node_modules`. It is not part of the root workspace, so it cannot break the bot or API.

### Step 2 — Discord Developer Portal

1. Go to https://discord.com/developers/applications and open the **SDK application** (the same one SDK API uses — Client ID `1562880881377415309`).
2. Open **OAuth2**.
3. Under **Redirects** select **Add Redirect** and paste exactly:
   `http://localhost:3000/api/auth/callback/discord`
4. Select **Save Changes**.
5. Copy the **Client ID**. Copy the **Client Secret** (if you can't see it, select **Reset Secret**; if you reset it, also update `apps/api/.env`).

### Step 3 — Find your Discord User ID

Discord → **User Settings → Advanced → Developer Mode ON**. Then right-click your own name → **Copy User ID**.

### Step 4 — Create the settings file

```powershell
copy .env.example .env.local
notepad .env.local
```

Fill in:

| Setting | What to put |
| --- | --- |
| `DISCORD_CLIENT_ID` | From Step 2 |
| `DISCORD_CLIENT_SECRET` | From Step 2 |
| `MONGODB_URI` | Your Atlas connection string (same cluster as the bot is fine) |
| `MONGODB_DB_NAME` | Leave as `sdk-website-dev` (keeps website data separate from bot data) |
| `SESSION_SECRET` | Run `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` and paste the result |
| `PLATFORM_ADMIN_DISCORD_IDS` | Your Discord User ID from Step 3 |

**MongoDB Atlas:** check **Network Access** allows your current IP address, or sign-in will fail with "Discord or the database did not respond".

### Step 5 — Start

```powershell
npm run dev
```

Open **http://localhost:3000**.

### Step 6 — (Optional) Connect SDK API

In a second PowerShell window, from the `SDK Platform` folder: `npm run dev:api`.
The staff **SDK Platform** page will then show SDK API as **Connected**. It only says Connected after a real health check passes.

---

## Testing

### Test sign-in
1. Select **Sign In** → **Sign in with Discord** → **Authorize**.
2. You return to the website. Because your ID is in `PLATFORM_ADMIN_DISCORD_IDS`, you go to the **Staff View**.
3. Check: **Staff View → Audit Logs** shows `account.created`, `role.assigned` (bootstrap) and `auth.signin`.

### Test Member View
Select **Member View** (top bar). Check Overview, My Profile (shows your real Discord ID and SDK Member ID), Digital Membership Card.
Your membership status is **Guest** — signing in never makes someone a member.

### Test Staff View and permissions
1. **Roles & Permissions**: every role and its permissions, from the database.
2. Ask a second person to sign in. They see **only** the Member Portal.
3. Give them **Fixture & Event Officer**. They refresh: they now see a Staff View with **only** event/championship sections.
4. If they type `/staff/finance` in the address bar, the server sends them back with "You do not have permission".
5. **Membership Applications**: change their status → check Audit Logs.

### Sign out
Sidebar → **Sign Out**.

---

## Security summary

- OAuth2 authorization-code flow with **state** (CSRF) and **PKCE**. Scopes: `identify guilds.members.read` only (no email).
- Discord access token is used once and **never stored**.
- Session cookie: random, `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS, 30 days. Database stores only a hash.
- Discord ID stored as a **string**, uniquely indexed. SDK Member ID is permanent and independent of Discord.
- Permissions come from the **SDK database roles**, never Discord role names. Every staff page and action checks permission **on the server**.
- Audit log entries cannot be updated or deleted through the app.
- Vercel Web Analytics and Speed Insights: public pages only (`src/lib/analytics-filter.ts`). Staff, portal, sign-in and safeguarding addresses are never sent, and search text is removed. They load only after the visitor chooses "Accept statistics" (`src/components/CookieConsent.tsx`). New cookie? Add it to the register in `src/components/CookiePolicy.tsx`.
- No real medical, financial or safeguarding data.

## Folder structure

```
apps/website/
├─ public/brand/             Official SDK logos (copied from apps/bot/assets/branding)
├─ src/app/(public)/         Public website pages
├─ src/app/portal/           Member Portal
├─ src/app/staff/            Staff Dashboard (+ actions.ts: role & status changes)
├─ src/app/api/auth/         Discord sign-in, callback, sign-out
├─ src/components/           Header, footer, Saltire flag, dashboard UI
└─ src/lib/                  env, db, models, rbac (roles), auth, audit, events, finance, membership
```

## Known limitations / next steps

- **Pride of Scotland tartan:** no official tartan file was supplied. Save it as `public/brand/pride-of-scotland-tartan.jpg` and set `--sdk-tartan-image: url("/brand/pride-of-scotland-tartan.jpg")` in `globals.css` to enable it. Until then a plain blue/black/white stripe is shown, not an imitation tartan.
- **Eurostile font:** not licensed here, so a system font is used. Add licensed font files later.
- **Two Discord logins:** SDK API also has a login (`/auth/discord`, port 4000). For the demo the website has its own. Later we should decide which one is the single login. Recommended: move this logic into SDK API.
- Membership application form, event registration, payments, Guardian records: next phases.
- Social media links in the footer are placeholders until official links are confirmed.

---

© Scotland Deaf Karting (SDK). All rights reserved. Designed & Developed by [REV Creative Developer](https://revcreativedeveloper.com).
Proprietary. No open-source licence. Third-party packages keep their own licences.
