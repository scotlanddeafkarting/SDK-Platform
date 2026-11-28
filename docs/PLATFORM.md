# SDK Platform plan

Agreed 26 November 2026.

## Products

| Product                    | Folder         | Who uses it                                     | Connects to                                             |
| -------------------------- | -------------- | ----------------------------------------------- | ------------------------------------------------------- |
| SDK Guardian (Discord bot) | `apps/bot`     | Everyone on Discord                             | MongoDB directly via `@sdk/shared` (agreed 27 Nov 2026) |
| SDK API                    | `apps/api`     | The other apps                                  | MongoDB                                                 |
| SDK Hub                    | `apps/hub`     | Trustees and Admins, any browser                | SDK API                                                 |
| Website                    | `apps/website` | Public and members                              | SDK API                                                 |
| SDK Karting Manager        | `apps/km`      | Race day at Larkhall, Windows, can work offline | SDK API (syncs when online)                             |

## Rules

- One database (MongoDB Atlas). The API is the only way in for the website, Hub and Karting Manager.
- Apps that run in a browser or on a PC never hold the database password.
- Shared code (models, club rules, branding) goes in `packages/shared`.
- Each product is designed and approved before it is built.

## Build order

1. SDK API
2. SDK Hub
3. Website
4. SDK Karting Manager

## Decided

- Login: Log in with Discord
- API: Fastify. SDK Hub and website: Next.js. Karting Manager: TypeScript (Tauri, to confirm)
- Build and test on PC first

## Still to decide

- Hosting for the bot, API and website
- Karting Manager features and offline sync details
