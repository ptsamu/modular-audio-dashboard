# Modular Audio Dashboard

A private dashboard for the Modular Audio owner. GitHub OAuth checks the owner’s stable GitHub account ID both at sign-in and when resolving an existing session. The owner’s workspace keeps its Stripe connection, layouts, and dashboards. Marketing tracks Meta Ads, X Ads, Instagram, and X in one place.

## Project layout

```text
src/app/                 Sign-in, dashboard and marketing routes, and API handlers
src/components/          Branded dashboard, grid editor, and shadcn/ui primitives
src/features/            Authorization-checked server actions
src/server/              Authenticated data access, provider integrations, and Drizzle schema
src/widgets/             Widget definitions, registry, and layout validation
drizzle/                 Versioned Postgres migrations
scripts/                 Database migration and Vercel build commands
public/brand/            Wordmark, mark, and icon from modularaudio.co
```

## Local setup

1. Install Node.js 22 or later, run `npm ci`, and copy `.env.example` to `.env.local`.
2. Create a Postgres database. Set `DATABASE_URL` to the application connection string and `DATABASE_URL_UNPOOLED` to a direct or session-mode connection for migrations.
3. Generate distinct values for `AUTH_SECRET` and `STRIPE_ENCRYPTION_KEY` with `openssl rand -base64 32`. Keep the encryption key stable while stored Stripe connections are in use.
4. Register a GitHub OAuth app with callback `http://localhost:3000/api/auth/callback/github`. Set its client ID and secret in `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET`.
5. Set `DASHBOARD_OWNER_GITHUB_ID` to the numeric ID of the GitHub account that should have access. Find it in `https://api.github.com/users/<username>` under `id`.
6. Run `npm run db:migrate` and `npm run dev`. Sign in as the configured GitHub owner.

Run `npm run build` and `npm run typecheck` to check the production bundle and TypeScript. To change the schema, edit `src/server/db/schema.ts`, run `npm run db:generate`, and commit the generated migration and metadata together.

## Deploy to Vercel

1. Import the private GitHub repository into a Vercel Next.js project. Use Node.js 22 or later and `npm run vercel-build` as the build command.
2. Connect Postgres to the project, for example via the [Neon Marketplace integration](https://vercel.com/marketplace/neon). Provide `DATABASE_URL` and a direct `DATABASE_URL_UNPOOLED` in Production. Use an isolated database for preview deployments.
3. Set the values from `.env.example` under Project Settings → Environment Variables. Store credentials and both generated keys as sensitive values. Set `DASHBOARD_OWNER_GITHUB_ID` to the existing owner’s GitHub ID so their Stripe connection and personal workspace keep working. Set `AUTH_URL` to the production origin if you need a canonical Auth.js URL.
4. Register a separate production GitHub OAuth app with callback `https://<production-host>/api/auth/callback/github`. Put its credentials directly in Vercel.
5. Deploy the project. The production build applies checked-in migrations before compiling when `DATABASE_URL` is set. Preview databases can be migrated explicitly. Sign in and verify that the workspace opens and a layout edit survives a reload.

## Connect Stripe

1. In the Stripe Dashboard, create a restricted API key with **Charges → Read** access. Use a sandbox key for testing.
2. Sign in as a workspace admin and open **Stripe** in the workspace navigation.
3. Enter the key and reporting currency, then select **Connect Stripe**. The dashboard uses the connected workspace’s charge data for gross captured revenue, transactions, and recent payment activity.

Restricted keys are verified server-side and stored encrypted in Postgres. Only members of the connected workspace can read its widget data. Stripe does not supply site traffic or conversion metrics, so those tiles show that they require app analytics on a connected dashboard.

## Connect marketing accounts

Sign in and choose **Marketing**. Each card has its own connection form. The app verifies read access before saving credentials and encrypts them in Postgres. An individual provider failure leaves the other reports available.

| Card | Enter in the dashboard | Report |
| --- | --- | --- |
| Meta Ads | Ad account ID (with or without `act_`) and Meta Marketing API token with `ads_read` and access to the ad account | Spend, impressions, clicks, engagements, and campaigns over 7, 30 or 90 days |
| X Ads | Ads API account ID, API key and secret, and user access token and secret from an Ads API-enabled X app with read permissions | Seven-day campaign spend, impressions, clicks, and engagement across X placements |
| Instagram | Instagram business account ID and Meta Graph token with `instagram_basic` and applicable Page access. Link a Professional Instagram account to a Facebook Page first. | Followers, following, post count, latest posts, likes, and comments |
| X / Twitter | Public X username and an app Bearer Token with read access to X API v2 user and timeline endpoints | Followers, following, post count, latest posts, likes, replies, reposts, quotes, and available view counts |

Provider access plans and Meta token expiry apply. Use **Manage connection** to replace an expired token or disconnect a source. Reports cache for up to five minutes. The X Ads report uses the synchronous seven-day API, and the Meta Ads date filter controls the Meta card. An em dash means the provider did not supply that metric or there is no applicable denominator.

## How to add a new widget in 3 steps

1. Add one file under `src/widgets/` using `defineWidget`. Follow an existing widget for the title, description, default size, optional breakpoint sizes, and typed component.
2. Define a Zod object with defaults for its settings. Add `.meta({ title: "Readable label" })` to label form fields. String, numeric, boolean, and enum fields generate settings controls. For data widgets, define `fetchData` using the authorized sources provided to the widget.
3. Register it under a stable ID in `src/widgets/registry.ts`. The Add Widget panel and server-side layout validation pick it up from the registry.

The workspace slug must belong to the signed-in owner and is resolved through their membership. Postgres queries use the resolved workspace ID, and mutations recheck the caller's role. Personal layout rows reference both the workspace dashboard and its member. Save revisions detect conflicting edits from multiple tabs.
