# Supabase setup

1. Create a Supabase project.
2. Run the migrations in timestamp order in the SQL Editor: `20261208000000_game_nights.sql`, then `20261214000000_user_profiles.sql`.
3. Configure the static frontend with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The anon key is intended for browser use; never put a service-role key in the frontend.
4. Enable email/password sign-in in Supabase Auth. Email confirmation may be enabled; new users will be told to confirm their address.
5. Add the deployed site and local dev URL to Supabase Auth's allowed redirect URLs.

For Clerk deployments, configure a Clerk JWT template for Supabase that includes the `authenticated` role and use its name for `VITE_CLERK_SUPABASE_JWT_TEMPLATE` (defaults to `supabase`). The client sends that Clerk token to Supabase for Game Night queries. The schema stores provider subject IDs as text so it supports both Supabase Auth UUIDs and Clerk IDs. Do not mix the same person's Supabase Auth and Clerk identities unless you intend them to be separate memberships.

To publish changes from the global catalog editor to every device, issue the signed-in admin a trusted `app_metadata.catalog_admin = true` JWT claim. Supabase RLS enforces this claim; the in-browser admin unlock is only for local editing and is not authorization. Without the claim, catalog changes still save locally and the UI reports that remote sync was denied.

## RLS model

- Game Night creation and code-based joining use `create_game_night` and `join_game_night` security-definer functions. They require an authenticated user and add the appropriate host/member record transactionally. Do not grant direct insert access to `game_nights` or `game_night_members`.
- Members can read their own Game Night's profiles, enabled games, rules, inventory, and match history. Only a host can edit the family setup, enabled games, rules, local games, or inventory.
- Members can create match logs and their player rows. Authors and hosts can update/delete those records. The global leaderboard RPC exposes only profile display names, Game Night names, and aggregate results, not account identifiers.
- The global catalog row is public-read. Only a signed-in token with the trusted `catalog_admin` claim can write it.
- The `game-night-assets` bucket is public-read for display. Upload/update/delete is restricted to authenticated hosts and storage paths prefixed with the Game Night UUID.

Local mode remains available when Supabase environment variables are absent, but its data is browser-local and is not shared across devices.

The `user_profiles` migration stores account usernames under the authenticated token subject, which supports both Supabase Auth IDs and Clerk IDs. Usernames are read from and written to this table when Supabase is configured; browser-only local mode does not synchronize usernames.
