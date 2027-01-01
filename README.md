# Gscreen Rewards

Next.js, TypeScript, PostgreSQL, and Prisma starter for a rewards platform. Stage 1 includes account signup/login, a pending/available coin ledger, an admin read-only dashboard, and Terms/Privacy pages. Stage 2 currently includes local-only mock postback adapters and an idempotent ledger pipeline; real network credentials and production callbacks remain disabled.

## Local development

Requirements: Node.js 24 and PostgreSQL 14 or newer.

1. Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL database.
2. Set `AUTH_SECRET` to a unique random value of at least 32 characters. For example, generate one locally with `openssl rand -base64 32`.
3. Install dependencies and initialize the database:

   ```sh
   npm install
   npx prisma migrate deploy
   ```

4. Start Next.js:

   ```sh
   npm run dev
   ```

Visit <http://localhost:3000>. Signup creates a regular user; it never grants admin access based on a public form value. To promote an existing account, run this from a trusted environment with database access:

```sh
npm run admin:promote -- member@example.com
```

The admin dashboard is at `/admin`. It displays member and wallet ledger summaries and does not provide direct balance editing.

## Tests and checks

```sh
npm test
npm run lint
npx tsc --noEmit
npm run build
```

The postback integration tests use PostgreSQL configured in `.env`. To manually check signup, login, and the dashboard, run the app with PostgreSQL configured in `.env`.

## Render deployment

Connect this repository to Render and use the included `render.yaml` Blueprint. It provisions the web service and PostgreSQL database, runs Prisma migrations at startup, and generates `AUTH_SECRET` in Render. Review the selected Render plans and region before deploying. Promote the first administrator only after registering its account, using the trusted command above in an environment configured with the production `DATABASE_URL`.

Do not commit `.env` or paste production credentials into source control. `.env.example` contains placeholders only.

## Current reward policy

- 1,000 coins represent $1.
- Eligible rewards are held pending for 30–45 days while verified.
- Intended net-revenue split: 70% to the participant, 10% to a directly referring member when applicable, and 20% to the platform. When there is no eligible referrer, the unallocated referral share remains with the platform.
- The planned minimum withdrawal is 3,000 coins ($3); withdrawals and payment methods are not enabled in Stage 1.
- There is no joining fee or promise of income. Only ad providers that permit cash-convertible rewards may be enabled.

## Stage 2 mock postbacks

Each mock adapter lives in its own file under `src/lib/networks/`. The matching `MOCK_CPX_SECRET`, `MOCK_AYET_SECRET`, `MOCK_LOOTABLY_SECRET`, or `MOCK_BITLABS_SECRET` enables only that provider's mock endpoint in non-production environments. Omit these secrets to leave that mock disabled. Mock requests use a test-only HMAC-SHA256 over the exact raw JSON body in the `x-mock-signature` header. The endpoint is hard-disabled in production; this shared mock signature is not any provider's real signature.

The callback pipeline records provider event IDs and conversion IDs transactionally, credits pending coins once, and handles reversals. Mock credits are held for 45 days; a Render cron service runs `npm run db:release` hourly to move matured earnings into available balance. Run `npm test` with the local PostgreSQL database running to exercise signature rejection, duplicate delivery, reversal, release timing, and revenue-split behavior.

Official docs reviewed:

- [CPX Research integration documentation](https://cpx-research.com/en/doc.php) describes its secure hash for user integration, but does not provide enough publicly accessible postback-signature detail to implement a real callback safely.
- [ayeT public documentation index](https://docs.ayetstudios.com/user-support/sitemap.md) currently exposes user-support material, not publisher callback authentication details. Its real adapter remains unimplemented.
- [Lootably Postbacks](https://documentation.lootably.com/docs/postbacks.md) and [Conversion Webhooks](https://documentation.lootably.com/docs/conversion-webhooks.md) describe distinct auth and event formats, including webhook reconciliation states.
- [BitLabs callback hashing](https://developer.bitlabs.ai/docs/securing-callbacks-through-hashing.md), [reward/reconciliation callbacks](https://developer.bitlabs.ai/docs/general-reward-callbacks.md), and [callback parameters](https://developer.bitlabs.ai/docs/callback-parameters.md) document URL HMAC validation, transaction IDs, and reconciliation references.

The mock adapters intentionally do not claim compatibility with these provider protocols. Do not configure production provider credentials until their provider-specific adapters and signatures are implemented and verified against the partner dashboard.

## Project layout

- `src/app`: Next.js pages and API routes
- `src/lib`: authentication, Prisma client, and reward policy
- `prisma`: PostgreSQL data model and migrations
- `.devcontainer`: VS Code dev container
- `render.yaml`: Render Blueprint
