# SDK API

The secure gate between the SDK apps (SDK Hub, website, Karting Manager) and the
club database. SDK Guardian (the bot) uses the database directly through
`@sdk/shared`; the other apps only ever talk to this API.

## Run on your PC

```powershell
copy apps\api\.env.example apps\api\.env    # then fill it in
npm install                                 # in the SDK Platform folder
npm run dev:api
```

Check it works: open http://localhost:4000/health in a browser — you should see `"status":"ok"`.

## Stage 1 endpoints

| Method | Address                  | What it does                                              | Who       |
| ------ | ------------------------ | --------------------------------------------------------- | --------- |
| GET    | `/health`                | Is the API running and connected to the database?         | Anyone    |
| GET    | `/auth/discord`          | Starts "Log in with Discord"                              | Anyone    |
| GET    | `/auth/discord/callback` | Discord sends people back here; creates the login session | Anyone    |
| POST   | `/auth/logout`           | Ends the session                                          | Logged in |
| GET    | `/me`                    | Who am I, my level and my offices                         | Logged in |

## Security

- Login only for people **in the SDK server** who have **agreed to the rules** (Guest or above).
- Session cookie: random, `HttpOnly`, `SameSite=Lax`, `Secure` in production, 8 hours.
  The database stores only a **hash** of it. The Discord access token is never stored.
- Discord roles are re-checked every 5 minutes; leaving the server ends the session.
- Changes (POST/PATCH/DELETE) are only accepted from websites in `ALLOWED_ORIGINS`.
- Rate limits: 120 requests/minute, 10 login attempts/minute per address.
- Security headers (helmet). Errors never show technical details — only a reference code.
- Every login, logout and refused login is written to the audit log.

## Permission levels (shared with the bot)

| Level | Name      | Discord roles                                              |
| ----- | --------- | ---------------------------------------------------------- |
| 0     | Everyone  | —                                                          |
| 1     | Guest     | Guest                                                      |
| 2     | Member    | SDK Member, SDK Junior Member                              |
| 3     | Volunteer | Volunteer                                                  |
| 4     | Officer   | Secretary and other officer roles (no Trustee-only access) |
| 5     | Trustee   | Trustees, Chairperson, Treasurer                           |
| 6     | Admin     | Admins, SDK Founder, server owner                          |

Offices (extra access for specific data): chairperson, secretary, treasurer,
fixturesEventsOfficer, safeguardingOfficer, team captains and managers, socialMediaOfficer.
