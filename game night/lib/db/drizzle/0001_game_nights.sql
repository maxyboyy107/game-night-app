CREATE TABLE IF NOT EXISTS game_nights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(80) NOT NULL,
  join_code varchar(4) NOT NULL,
  host_user_id text NOT NULL REFERENCES user_profiles(user_id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_nights_join_code_format CHECK (join_code ~ '^[A-Z]{4}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS game_nights_join_code_unique ON game_nights(join_code);
CREATE INDEX IF NOT EXISTS game_nights_host_idx ON game_nights(host_user_id);

CREATE TABLE IF NOT EXISTS gn_members (
  game_night_id uuid NOT NULL REFERENCES game_nights(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES user_profiles(user_id) ON DELETE CASCADE,
  role varchar(16) NOT NULL DEFAULT 'member' CHECK (role IN ('host', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gn_members_pk PRIMARY KEY (game_night_id, user_id)
);
CREATE INDEX IF NOT EXISTS gn_members_user_idx ON gn_members(user_id);

CREATE TABLE IF NOT EXISTS active_game_nights (
  user_id text PRIMARY KEY REFERENCES user_profiles(user_id) ON DELETE CASCADE,
  game_night_id uuid NOT NULL REFERENCES game_nights(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS active_game_nights_night_idx ON active_game_nights(game_night_id);

ALTER TABLE family_members ADD COLUMN IF NOT EXISTS game_night_id uuid REFERENCES game_nights(id) ON DELETE CASCADE;
ALTER TABLE family_members ADD COLUMN IF NOT EXISTS avatar varchar(120);
ALTER TABLE family_members ADD COLUMN IF NOT EXISTS color varchar(7);
CREATE INDEX IF NOT EXISTS family_members_night_idx ON family_members(game_night_id);

CREATE TABLE IF NOT EXISTS game_night_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_night_id uuid NOT NULL REFERENCES game_nights(id) ON DELETE CASCADE,
  title varchar(120),
  played_at timestamptz NOT NULL DEFAULT now(),
  note text,
  created_by_user_id text NOT NULL REFERENCES user_profiles(user_id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_night_events_night_date_idx ON game_night_events(game_night_id, played_at);

CREATE TABLE IF NOT EXISTS family_house_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_night_id uuid NOT NULL REFERENCES game_nights(id) ON DELETE CASCADE,
  game_slug varchar(160) NOT NULL,
  rules text NOT NULL,
  updated_by_user_id text NOT NULL REFERENCES user_profiles(user_id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS family_house_rules_night_game_unique ON family_house_rules(game_night_id, game_slug);

CREATE TABLE IF NOT EXISTS local_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_night_id uuid NOT NULL REFERENCES game_nights(id) ON DELETE CASCADE,
  slug varchar(160) NOT NULL,
  title varchar(120) NOT NULL,
  description text NOT NULL DEFAULT '',
  players varchar(80) NOT NULL DEFAULT '',
  duration varchar(80) NOT NULL DEFAULT '',
  rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  scorekeeper_modes jsonb NOT NULL,
  created_by_user_id text NOT NULL REFERENCES user_profiles(user_id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS local_games_night_slug_unique ON local_games(game_night_id, slug);
CREATE INDEX IF NOT EXISTS local_games_night_title_idx ON local_games(game_night_id, title);

CREATE TABLE IF NOT EXISTS game_variations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_night_id uuid REFERENCES game_nights(id) ON DELETE CASCADE,
  game_slug varchar(160),
  local_game_id uuid REFERENCES local_games(id) ON DELETE CASCADE,
  name varchar(80) NOT NULL,
  created_by_user_id text NOT NULL REFERENCES user_profiles(user_id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_variations_target_check CHECK (
    (game_slug IS NOT NULL AND local_game_id IS NULL) OR
    (game_slug IS NULL AND local_game_id IS NOT NULL AND game_night_id IS NOT NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS game_variations_global_unique ON game_variations(game_slug, name)
  WHERE game_night_id IS NULL AND local_game_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS game_variations_night_unique ON game_variations(game_night_id, game_slug, name)
  WHERE game_night_id IS NOT NULL AND local_game_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS game_variations_local_unique ON game_variations(local_game_id, name)
  WHERE local_game_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS game_variations_game_idx ON game_variations(game_slug);
CREATE INDEX IF NOT EXISTS game_variations_night_idx ON game_variations(game_night_id);

CREATE TABLE IF NOT EXISTS gn_inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_night_id uuid NOT NULL REFERENCES game_nights(id) ON DELETE CASCADE,
  game_slug varchar(160) NOT NULL,
  catalog_item_id varchar(200) NOT NULL,
  is_owned boolean NOT NULL DEFAULT true,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  updated_by_user_id text NOT NULL REFERENCES user_profiles(user_id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS gn_inventory_item_unique ON gn_inventory_items(game_night_id, game_slug, catalog_item_id);

CREATE TABLE IF NOT EXISTS game_log_context (
  game_session_id uuid PRIMARY KEY REFERENCES game_sessions(id) ON DELETE CASCADE,
  game_night_id uuid NOT NULL REFERENCES game_nights(id) ON DELETE CASCADE,
  game_night_event_id uuid REFERENCES game_night_events(id) ON DELETE SET NULL,
  local_game_id uuid REFERENCES local_games(id) ON DELETE SET NULL,
  variation_id uuid REFERENCES game_variations(id) ON DELETE SET NULL,
  played_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_log_context_night_played_idx ON game_log_context(game_night_id, played_at);

WITH numbered_users AS (
  SELECT user_id, username, row_number() OVER (ORDER BY user_id) - 1 AS sequence
  FROM user_profiles
)
INSERT INTO game_nights (name, join_code, host_user_id)
SELECT
  username || '''s Game Night',
  chr(65 + ((sequence / 17576) % 26)) ||
  chr(65 + ((sequence / 676) % 26)) ||
  chr(65 + ((sequence / 26) % 26)) ||
  chr(65 + (sequence % 26)),
  user_id
FROM numbered_users
ON CONFLICT (join_code) DO NOTHING;

INSERT INTO gn_members (game_night_id, user_id, role)
SELECT id, host_user_id, 'host' FROM game_nights
ON CONFLICT (game_night_id, user_id) DO NOTHING;

INSERT INTO active_game_nights (user_id, game_night_id)
SELECT user_id, id FROM game_nights
ON CONFLICT (user_id) DO NOTHING;

UPDATE family_members AS member
SET game_night_id = night.id
FROM game_nights AS night
WHERE member.game_night_id IS NULL
  AND member.owner_user_id = night.host_user_id;

INSERT INTO game_night_events (id, game_night_id, title, played_at, note, created_by_user_id)
SELECT session.id, night.id, coalesce(session.game_title, session.game_slug),
       coalesce(session.finished_at, session.started_at), session.note, session.user_id
FROM game_sessions AS session
JOIN game_nights AS night ON night.host_user_id = session.user_id
ON CONFLICT (id) DO NOTHING;

INSERT INTO game_log_context (game_session_id, game_night_id, game_night_event_id, played_at)
SELECT session.id, night.id, session.id, coalesce(session.finished_at, session.started_at)
FROM game_sessions AS session
JOIN game_nights AS night ON night.host_user_id = session.user_id
ON CONFLICT (game_session_id) DO NOTHING;
