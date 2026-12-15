import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type GameNightRow = {
  id: string;
  name: string;
  join_code: string;
  host_user_id: string;
  created_at: string;
};

export type FamilyProfileRow = {
  id: string;
  game_night_id: string;
  display_name: string;
  is_active: boolean;
  created_by: string;
  created_at: string;
};

export type GameNightGameRow = {
  game_night_id: string;
  game_slug: string;
  enabled_variations: string[];
  added_by: string;
  added_at: string;
};

export type HouseRuleRow = {
  id: string;
  game_night_id: string;
  title: string;
  body: string;
  game_slug: string | null;
  created_by: string;
  created_at: string;
};

export type CustomGameRow = {
  id: string;
  game_night_id: string;
  slug: string;
  game_data: Json;
  created_by: string;
  created_at: string;
};

export type InventoryRow = {
  id: string;
  game_night_id: string;
  game_slug: string;
  name: string;
  description: string;
  image_url: string | null;
  created_by: string;
  created_at: string;
};

export type MatchLogRow = {
  id: string;
  game_night_id: string;
  game_slug: string;
  game_title: string;
  mode_id: string;
  mode_name: string;
  strategy: "points" | "winner";
  score_direction: "highest" | "lowest" | null;
  variation: string | null;
  note: string | null;
  source: "live" | "offline";
  origin_session_id: string | null;
  recorded_by: string;
  played_at: string;
  created_at: string;
};

export type MatchPlayerRow = {
  id: string;
  match_log_id: string;
  family_profile_id: string | null;
  player_name: string;
  score: number | null;
  is_winner: boolean;
  is_account_holder: boolean;
  ordinal: number;
  created_by: string;
  created_at: string;
};

export type CatalogStateRow = {
  id: "global";
  catalog: Json;
  updated_by: string;
  updated_at: string;
};

export type UserProfileRow = {
  user_id: string;
  username: string;
  created_at: string;
  updated_at: string;
};

export type LiveGameSessionRow = {
  id: string;
  game_night_id: string;
  host_user_id: string;
  game_slug: string;
  game_title: string;
  mode_name: string;
  score_direction: "highest" | "lowest" | null;
  players: Json;
  started_at: string;
  updated_at: string;
  is_live: boolean;
};

export type FeedbackPostRow = {
  id: string;
  post_type: "feedback" | "edit_suggestion";
  title: string;
  body: string;
  game_slug: string | null;
  section_title: string | null;
  author_user_id: string;
  author_name: string;
  created_at: string;
};

export type FeedbackReplyRow = {
  id: string;
  post_id: string;
  author_user_id: string;
  author_name: string;
  body: string;
  created_at: string;
};

export type AppNotificationRow = {
  id: string;
  audience: "admin" | "user";
  recipient_user_id: string | null;
  post_id: string | null;
  message: string;
  href: string;
  created_at: string;
  read_at: string | null;
};

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      user_profiles: Table<
        UserProfileRow,
        {
          user_id: string;
          username: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      game_nights: Table<
        GameNightRow,
        {
          id?: string;
          name: string;
          join_code: string;
          host_user_id: string;
          created_at?: string;
        }
      >;
      game_night_members: Table<
        {
          game_night_id: string;
          user_id: string;
          role: "host" | "player";
          joined_at: string;
          hidden_at: string | null;
        },
        {
          game_night_id: string;
          user_id: string;
          role?: "host" | "player";
          joined_at?: string;
          hidden_at?: string | null;
        }
      >;
      family_profiles: Table<
        FamilyProfileRow,
        {
          id?: string;
          game_night_id: string;
          display_name: string;
          is_active?: boolean;
          created_by: string;
          created_at?: string;
        }
      >;
      game_night_games: Table<
        GameNightGameRow,
        {
          game_night_id: string;
          game_slug: string;
          enabled_variations?: string[];
          added_by: string;
          added_at?: string;
        }
      >;
      house_rules: Table<
        HouseRuleRow,
        {
          id?: string;
          game_night_id: string;
          title: string;
          body: string;
          game_slug?: string | null;
          created_by: string;
          created_at?: string;
        }
      >;
      custom_games: Table<
        CustomGameRow,
        {
          id?: string;
          game_night_id: string;
          slug: string;
          game_data: Json;
          created_by: string;
          created_at?: string;
        }
      >;
      game_night_inventory: Table<
        InventoryRow,
        {
          id?: string;
          game_night_id: string;
          game_slug: string;
          name: string;
          description?: string;
          image_url?: string | null;
          created_by: string;
          created_at?: string;
        }
      >;
      match_logs: Table<
        MatchLogRow,
        {
          id?: string;
          game_night_id: string;
          game_slug: string;
          game_title: string;
          mode_id: string;
          mode_name: string;
          strategy: "points" | "winner";
          score_direction?: "highest" | "lowest" | null;
          variation?: string | null;
          note?: string | null;
          source: "live" | "offline";
          origin_session_id?: string | null;
          recorded_by: string;
          played_at?: string;
          created_at?: string;
        }
      >;
      match_players: Table<
        MatchPlayerRow,
        {
          id?: string;
          match_log_id: string;
          family_profile_id?: string | null;
          player_name: string;
          score?: number | null;
          is_winner?: boolean;
          is_account_holder?: boolean;
          ordinal: number;
          created_by: string;
          created_at?: string;
        }
      >;
      live_game_sessions: Table<
        LiveGameSessionRow,
        {
          id: string;
          game_night_id: string;
          host_user_id: string;
          game_slug: string;
          game_title: string;
          mode_name: string;
          score_direction?: "highest" | "lowest" | null;
          players: Json;
          started_at: string;
          updated_at?: string;
          is_live?: boolean;
        }
      >;
      feedback_posts: Table<
        FeedbackPostRow,
        {
          id?: string;
          post_type: "feedback" | "edit_suggestion";
          title: string;
          body: string;
          game_slug?: string | null;
          section_title?: string | null;
          author_user_id?: string;
          author_name?: string;
          created_at?: string;
        }
      >;
      feedback_replies: Table<
        FeedbackReplyRow,
        {
          id?: string;
          post_id: string;
          author_user_id?: string;
          author_name?: string;
          body: string;
          created_at?: string;
        }
      >;
      app_notifications: Table<
        AppNotificationRow,
        {
          id?: string;
          audience: "admin" | "user";
          recipient_user_id?: string | null;
          post_id?: string | null;
          message: string;
          href: string;
          created_at?: string;
          read_at?: string | null;
        },
        { read_at?: string | null }
      >;
      catalog_state: Table<
        CatalogStateRow,
        {
          id?: "global";
          catalog: Json;
          updated_by: string;
          updated_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      create_game_night: { Args: { p_name: string }; Returns: GameNightRow };
      join_game_night: { Args: { p_join_code: string }; Returns: GameNightRow };
      hide_game_night: {
        Args: { p_game_night_id: string };
        Returns: undefined;
      };
      leave_game_night: {
        Args: { p_game_night_id: string };
        Returns: undefined;
      };
      delete_game_night: {
        Args: { p_game_night_id: string };
        Returns: undefined;
      };
      is_catalog_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      global_game_leaderboard: {
        Args: { p_game_slug: string; p_mode_id: string; p_limit?: number };
        Returns: Array<{
          family_profile_id: string;
          profile_name: string;
          game_night_name: string;
          games_played: number;
          wins: number;
          score: number | null;
        }>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const supabaseConfigError =
  Boolean(supabaseUrl) !== Boolean(supabaseAnonKey)
    ? "Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable Supabase."
    : null;

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient<Database>(supabaseUrl, supabaseAnonKey, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          persistSession: true,
        },
      })
    : null;

export const isSupabaseConfigured = supabase !== null;

let activeSupabaseClient: SupabaseClient<Database> | null = supabase;

export function getSupabaseClient(): SupabaseClient<Database> | null {
  return activeSupabaseClient;
}

export function setActiveSupabaseClient(
  client: SupabaseClient<Database> | null,
): void {
  activeSupabaseClient = client;
}

export function createClerkSupabaseClient(
  getToken: () => Promise<string | null>,
): SupabaseClient<Database> {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Supabase URL and anon key are required for Clerk data access.",
    );
  }
  return createClient<Database>(supabaseUrl, supabaseAnonKey, {
    accessToken: getToken,
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}
