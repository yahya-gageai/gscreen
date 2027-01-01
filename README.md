# Gscreen Rewards

Next.js, TypeScript, PostgreSQL, and Prisma starter for a rewards platform. Stage 1 includes account signup/login, a pending/available coin ledger, an admin read-only dashboard, and Terms/Privacy pages. No offer providers are connected yet, so the app does not currently award coins.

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

The reward-policy unit tests do not require a database. To manually check signup, login, and the dashboard, run the app with PostgreSQL configured in `.env`.

## Render deployment

Connect this repository to Render and use the included `render.yaml` Blueprint. It provisions the web service and PostgreSQL database, runs Prisma migrations at startup, and generates `AUTH_SECRET` in Render. Review the selected Render plans and region before deploying. Promote the first administrator only after registering its account, using the trusted command above in an environment configured with the production `DATABASE_URL`.

Do not commit `.env` or paste production credentials into source control. `.env.example` contains placeholders only.

## Current reward policy

- 1,000 coins represent $1.
- Eligible rewards are held pending for 30–45 days while verified.
- Intended net-revenue split: 70% to the participant, 10% to a directly referring member when applicable, and 20% to the platform. When there is no eligible referrer, the unallocated referral share remains with the platform.
- The planned minimum withdrawal is 3,000 coins ($3); withdrawals and payment methods are not enabled in Stage 1.
- There is no joining fee or promise of income. Only ad providers that permit cash-convertible rewards may be enabled.

## Project layout

- `src/app`: Next.js pages and API routes
- `src/lib`: authentication, Prisma client, and reward policy
- `prisma`: PostgreSQL data model and migrations
- `.devcontainer`: VS Code dev container
- `render.yaml`: Render Blueprint
