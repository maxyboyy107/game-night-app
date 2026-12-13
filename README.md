# game night :D v2.1.4

The frontend lives in `artifacts/games-io` and runs as a static single-page app. It has no runtime Express or `/api` dependency. The catalog loads immediately from browser storage or built-in seed data, then syncs with Supabase when configured.

## Run locally

From the workspace root:

```powershell
pnpm install
pnpm --filter @workspace/games-io dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5000`). Without Supabase or Clerk configuration, sign-in and Game Night data use browser-local storage and do not sync across devices.

## Supabase and auth

1. Follow [the Supabase setup and RLS notes](./supabase/README.md), including running the migration.
2. Create `artifacts/games-io/.env.local` with:

   ```text
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```

3. Restart the dev server. The app uses Supabase email/password auth when configured. Clerk remains supported when its publishable key is configured; see the Supabase notes for the JWT template required to access Supabase data.

Never put a Supabase service-role key in the frontend.

## Static deployment

Build and publish `artifacts/games-io/dist/public`:

```powershell
pnpm --filter @workspace/games-io build
```

The build emits a GitHub Pages `404.html` route fallback. For a project site, set `BASE_PATH=/repository-name/` when building; the default is `/`. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build-time environment variables in the static host.
