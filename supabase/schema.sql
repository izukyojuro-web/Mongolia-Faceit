-- MONGOL FACEIT — Standoff 2 Competitive Platform
-- Complete Production Supabase PostgreSQL Schema with Row-Level Security (RLS)
-- Note: Incremental migration file lives in supabase/migrations/20261129_complete_esports_expansion.sql

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  mongol_faceit_id TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE NOT NULL CHECK (char_length(username) BETWEEN 3 AND 24),
  standoff_id TEXT NOT NULL,
  avatar_url TEXT NOT NULL,
  elo INTEGER NOT NULL DEFAULT 1000 CHECK (elo >= 100),
  matches_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  kills INTEGER NOT NULL DEFAULT 0,
  deaths INTEGER NOT NULL DEFAULT 0,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'moderator', 'admin')),
  is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  team_id UUID NULL,
  region TEXT NOT NULL DEFAULT 'Ulaanbaatar, MN',
  discord_linked BOOLEAN NOT NULL DEFAULT FALSE,
  discord_id TEXT NULL,
  discord_username TEXT NULL,
  is_verified_player BOOLEAN NOT NULL DEFAULT FALSE,
  equipped_badge_id TEXT NULL,
  equipped_frame_id TEXT NULL,
  equipped_decoration_id TEXT NULL,
  showcase_trophy_ids TEXT[] NOT NULL DEFAULT '{}',
  coins INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.player_levels (
  player_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  total_missions_completed INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.xp_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  source_key TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.missions (
  id TEXT PRIMARY KEY,
  cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly')),
  title_en TEXT NOT NULL,
  title_mn TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_mn TEXT NOT NULL,
  metric TEXT NOT NULL,
  target_value INTEGER NOT NULL CHECK (target_value > 0),
  xp_reward INTEGER NOT NULL CHECK (xp_reward >= 0),
  fp_reward INTEGER NOT NULL DEFAULT 0,
  premium_only BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.player_missions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mission_id TEXT NOT NULL REFERENCES public.missions(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0,
  claimed_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, mission_id, period_key)
);

CREATE TABLE IF NOT EXISTS public.inventory_items (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('badge', 'frame', 'trophy', 'seasonal', 'medal', 'decoration')),
  name_en TEXT NOT NULL,
  name_mn TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_mn TEXT NOT NULL,
  image_key TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'rare', 'epic', 'legendary')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.player_inventory (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  ownership_status TEXT NOT NULL DEFAULT 'owned' CHECK (ownership_status IN ('owned', 'equipped', 'revoked')),
  source TEXT NOT NULL DEFAULT 'system',
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.teams (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL CHECK (char_length(name) BETWEEN 2 AND 32),
  tag TEXT NOT NULL CHECK (char_length(tag) BETWEEN 2 AND 6),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  captain_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  emblem_url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  achievements TEXT[] NOT NULL DEFAULT '{}',
  avg_elo INTEGER NOT NULL DEFAULT 1000,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  region TEXT NOT NULL DEFAULT 'Mongolia',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.team_members (
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  team_role TEXT NOT NULL DEFAULT 'player' CHECK (team_role IN ('owner', 'captain', 'player')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (team_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.team_invitations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  inviter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invitee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seasons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  season_number INTEGER UNIQUE NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'active', 'completed')),
  rank_reset_rule TEXT NOT NULL DEFAULT 'soft' CHECK (rank_reset_rule IN ('soft', 'percent_50', 'hard', 'none')),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  rewards_distributed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.season_players (
  season_id UUID NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  starting_elo INTEGER NOT NULL DEFAULT 1000,
  final_elo INTEGER NOT NULL DEFAULT 1000,
  peak_elo INTEGER NOT NULL DEFAULT 1000,
  matches_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  final_rank INTEGER NULL,
  PRIMARY KEY (season_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_code TEXT UNIQUE NOT NULL,
  season_id UUID NULL REFERENCES public.seasons(id) ON DELETE SET NULL,
  mode TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  map_name TEXT NULL,
  banned_maps TEXT[] NOT NULL DEFAULT '{}',
  room_code TEXT NOT NULL,
  room_password TEXT NOT NULL,
  host_player_id UUID NOT NULL REFERENCES public.profiles(id),
  team_a_name TEXT NOT NULL DEFAULT 'Team Alpha',
  team_b_name TEXT NOT NULL DEFAULT 'Team Bravo',
  team_a_score INTEGER NULL,
  team_b_score INTEGER NULL,
  mvp_player_id UUID NULL REFERENCES public.profiles(id),
  opponent_confirmed_by UUID NULL REFERENCES public.profiles(id),
  scheduled_at TIMESTAMPTZ NULL,
  submitted_by UUID NULL REFERENCES public.profiles(id),
  verified_by UUID NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS public.match_players (
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  team_side TEXT NULL CHECK (team_side IN ('A', 'B')),
  kills INTEGER NOT NULL DEFAULT 0,
  deaths INTEGER NOT NULL DEFAULT 0,
  assists INTEGER NOT NULL DEFAULT 0,
  elo_delta INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (match_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.match_evidence (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  leaderboard_image_url TEXT NOT NULL,
  standoff_id_image_url TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.match_disputes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  raised_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolution_note TEXT NULL,
  resolved_by UUID NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS public.tournaments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  rules TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT '5v5 Single Elimination',
  bracket_type TEXT NOT NULL DEFAULT 'single_elimination' CHECK (bracket_type IN ('single_elimination', 'double_elimination')),
  registration_mode TEXT NOT NULL DEFAULT 'team' CHECK (registration_mode IN ('team', 'solo', 'both')),
  prize_pool TEXT NOT NULL,
  max_teams INTEGER NOT NULL DEFAULT 16 CHECK (max_teams IN (8, 16, 32)),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'live', 'completed')),
  registration_deadline TIMESTAMPTZ NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  champion_team_id UUID NULL REFERENCES public.teams(id),
  mvp_player_id UUID NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tournament_teams (
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected', 'disqualified')),
  disqualification_reason TEXT NULL,
  seed_rank INTEGER NULL,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tournament_id, team_id)
);

CREATE TABLE IF NOT EXISTS public.tournament_matches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  bracket_side TEXT NOT NULL DEFAULT 'upper' CHECK (bracket_side IN ('upper', 'lower', 'grand_final')),
  round_index INTEGER NOT NULL,
  slot_index INTEGER NOT NULL,
  team_a_id UUID NULL REFERENCES public.teams(id),
  team_b_id UUID NULL REFERENCES public.teams(id),
  winner_team_id UUID NULL REFERENCES public.teams(id),
  match_id UUID NULL REFERENCES public.matches(id),
  score_a INTEGER NULL,
  score_b INTEGER NULL,
  scheduled_at TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('free', 'pending_payment', 'active', 'cancelled', 'expired')),
  payment_provider TEXT NOT NULL DEFAULT 'manual_admin',
  payment_reference TEXT UNIQUE NOT NULL,
  amount_mnt INTEGER NOT NULL DEFAULT 0,
  authorized_by UUID NULL REFERENCES public.profiles(id),
  starts_at TIMESTAMPTZ NULL,
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.friend_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  from_player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (from_player_id, to_player_id)
);

CREATE TABLE IF NOT EXISTS public.friendships (
  player_a_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  player_b_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_a_id, player_b_id)
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  participant_a_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  participant_b_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (participant_a_id, participant_b_id)
);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.player_verifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mongol_faceit_id TEXT NOT NULL,
  standoff_id TEXT NOT NULL,
  verification_code TEXT NOT NULL,
  proof_image_url TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'in_game_screenshot',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewer_id UUID NULL REFERENCES public.profiles(id),
  review_note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'system',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_page TEXT NOT NULL DEFAULT 'home',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.standoff_accounts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_uid TEXT NOT NULL CHECK (game_uid ~ '^[0-9]{5,15}$'),
  nickname TEXT NOT NULL CHECK (char_length(trim(nickname)) BETWEEN 2 AND 32),
  avatar_url TEXT NULL,
  available_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verified_status IN ('verified', 'unverified', 'demo')),
  source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('provider', 'demo', 'manual')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  provider_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_standoff_accounts_user UNIQUE (user_id),
  CONSTRAINT uq_standoff_accounts_uid UNIQUE (game_uid)
);

ALTER TABLE public.standoff_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "standoff_accounts_select_public"
  ON public.standoff_accounts
  FOR SELECT
  USING (true);

CREATE POLICY "standoff_accounts_insert_own"
  ON public.standoff_accounts
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "standoff_accounts_update_own"
  ON public.standoff_accounts
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "standoff_accounts_delete_own"
  ON public.standoff_accounts
  FOR DELETE
  USING (auth.uid() = user_id);

