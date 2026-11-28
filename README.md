# SDK Platform

All software for **Scotland Deaf Karting (SDK)**. **Drive • Communicate • Belong.**

## What is in here

```
SDK Platform/
├─ apps/
│  ├─ bot/        SDK Guardian — Discord bot              ✅ in use
│  ├─ api/        SDK API — the secure gate to the database   🛠 stage 1
│  ├─ hub/        SDK Hub — admin panel in the browser        (planned)
│  ├─ website/    Public SDK website                          (planned)
│  └─ km/         SDK Karting Manager — Windows race-day app  (planned)
├─ packages/
│  └─ shared/     Code shared by the apps (config, permissions, database) ✅
└─ docs/          Platform plan and decisions
```

```
 SDK Guardian    Website    SDK Hub    Karting Manager
      │             └──────────┼──────────────┘
      │                        ▼
      │                    SDK API   ← checks login + permissions
      └────────────────────────┤
                               ▼
                            MongoDB  ← one database
```

## Build order

1. **SDK API**
2. **SDK Hub** (browser admin panel for Trustees and Admins)
3. **Website**
4. **SDK Karting Manager** (Windows, works offline on race day, syncs to the API)

## Commands (run in this folder)

| Command                   | What it does                           |
| ------------------------- | -------------------------------------- |
| `npm install`             | Install everything for every app       |
| `npm run dev:bot`         | Run SDK Guardian in development        |
| `npm run dev:api`         | Run SDK API in development (port 4000) |
| `npm run deploy:commands` | Register the bot's slash commands      |
| `npm run check`           | Type-check, lint and test every app    |

Each app keeps its own `.env` inside its folder (e.g. `apps/bot/.env`). Never commit `.env` files.
