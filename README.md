# Gscreen Rewards

Next.js, TypeScript, PostgreSQL, and Prisma rewards platform. It includes account signup/login, a pending/available coin ledger, an admin dashboard, Terms/Privacy pages, and manual withdrawals. Network adapters are currently local-only mocks; real network credentials and production callbacks remain disabled.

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

The admin dashboard is at `/admin`. It displays member and wallet ledger summaries and supports manual withdrawal review without direct balance editing.

### Isolated automated tests

Set `TEST_DATABASE_URL` to a separate local PostgreSQL database named `gscreen_test` on port 5432. Create and migrate it before the first test run:

```sh
createdb gscreen_test
npm run db:test:deploy
npm test
```

Vitest uses only `TEST_DATABASE_URL`; it refuses missing, remote, misnamed, production, or hosted targets and never falls back to `DATABASE_URL`.

For local development only, grant `doctordiet78f@gmail.com` a one-time 10,000-coin available balance:

```sh
npm run db:grant-test-coins
```

The account must already exist; the command will not create accounts. It refuses production/hosted environments and any database target except the local `gscreen` database on port 5432. The grant is fixed to this account and can be applied only once.

## Tests and checks

```sh
npm test
npm run lint
npx tsc --noEmit
npm run build
```

The postback and withdrawal integration tests use the separate `TEST_DATABASE_URL` configured in `.env`. To manually check signup, login, and the dashboard, run the app with the application `DATABASE_URL` configured in `.env`.

## Render deployment

The included `render.yaml` is a no-cost preview profile: a Free web service and a fresh Free PostgreSQL database named `gscreen_rewards_prod`, estimated at **$0/month** at current Render prices. It runs Prisma migrations at startup and generates `AUTH_SECRET` in Render. The Blueprint does not include a cron job or any paid resource. Mock networks, test-coin grants, and withdrawals are explicitly disabled on the deployed service; no mock secrets or test database URL are configured there.

Render's Free web service sleeps after 15 minutes without traffic and has a workspace-wide limit of 750 free instance hours per month. Free PostgreSQL is limited to 1 GB, has no backups, and expires 30 days after creation; after a further 14-day grace period, Render deletes its data. This configuration is for a temporary preview, not production use or durable user balances. There is no scheduled pending-reward release in this no-cost Blueprint. See Render's [free instance limitations](https://render.com/docs/free) and [current prices](https://render.com/pricing).

After you review the cost and limitations, connect this GitHub repository to Render, select the Blueprint, verify every resource is Free, and apply it yourself. Render will create a new empty database and deploy the app. Register your account, then promote the first administrator from a trusted environment configured with that production `DATABASE_URL`. Do not deploy the local test database or copy local users or balances.

Do not commit `.env` or paste production credentials into source control. `.env.example` contains placeholders only.

## Current reward policy

- 1,000 coins represent $1.
- Eligible rewards are held pending for 30–45 days while verified.
- Intended net-revenue split: 70% to the participant, 10% to a directly referring member when applicable, and 20% to the platform. When there is no eligible referrer, the unallocated referral share remains with the platform.
- The minimum withdrawal is 3,000 coins ($3), payable by JazzCash, Easypaisa, or bank transfer after manual admin review.
- There is no joining fee or promise of income. Only ad providers that permit cash-convertible rewards may be enabled.

## Withdrawals and fraud review

Withdrawal requests can use only available coins. Requested coins are held immediately; rejected requests return the held coins. Admin approval records the payment reference and an audit log entry. New accounts, recent reversals, and repeated requests are flagged for manual review; accounts with outstanding reversal debt cannot withdraw. Reversal debt is paid from future matured rewards before the remainder becomes available. The admin dashboard displays payout details and risk flags to authorized administrators.

## Stage 2 mock postbacks

Each mock adapter lives in its own file under `src/lib/networks/`. The matching `MOCK_CPX_SECRET`, `MOCK_AYET_SECRET`, `MOCK_LOOTABLY_SECRET`, or `MOCK_BITLABS_SECRET` enables only that provider's mock endpoint in non-production environments. Omit these secrets to leave that mock disabled. Mock requests use a test-only HMAC-SHA256 over the exact raw JSON body in the `x-mock-signature` header. The endpoint is hard-disabled in production; this shared mock signature is not any provider's real signature.

The callback pipeline records provider event IDs and conversion IDs transactionally, credits pending coins once, and handles reversals. Mock credits are held for 45 days. No Render cron service is provisioned in the no-cost deployment profile. Run `npm test` with the isolated local PostgreSQL test database to exercise signature rejection, duplicate delivery, reversal, release timing, and revenue-split behavior.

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
