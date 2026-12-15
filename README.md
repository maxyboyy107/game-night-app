# game night :D (v2.4.0)

Game Night is a searchable, wiki-style guide app for finding, learning, and playing games together.

## What's included

- A game catalog organized into categories and nested shelves.
- Game guides with rules, setup, player counts, play time, age recommendations, and equipment.
- Standalone variation articles, linked from their parent guides and search.
- A wiki-style admin workspace for editing categories, game guides, and variation articles.
- A scorekeeper creator with custom scorecards, winner rules, score targets, quick-add values, and negative-score support.
- Game Night sessions with players, notes, scorekeeping, and leaderboards.
- Separate all-games and Game Night home pages, with Game Night-specific game shelves and a player-count/category picker.
- Player profiles, favorites, game history, and equipment inventories.
- Usernames synchronized across devices when Supabase is configured.
- Game Night invitations, member controls, live score sharing, and undo for the host.
- Feedback posts, article edit suggestions, admin replies, and in-app notifications.
- Article and individual-section printing with clean, paper-friendly output.
- Browser-based storage, with optional Supabase authentication and data sync.

## Supabase setup

Apply the migrations in timestamp order, including
`supabase/migrations/20261215000000_v24_community_live.sql` after the existing
Game Night and user profile migrations. Configure the app with its Supabase URL
and anon key. Community features, cross-device Game Nights, and live score
sharing require a signed-in Supabase account.

To enable community administration, set the trusted
`app_metadata.catalog_admin` JWT claim to `true` for the intended Supabase user.
Do not use user-editable metadata for this claim.
