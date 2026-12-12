-- MONGOL FACEIT — COMPLETE ESPORTS PLATFORM EXPANSION MIGRATION
-- Safe, non-destructive PostgreSQL migration adding all 26+ tables,
-- foreign keys, indexes, unique constraints, and Row-Level Security (RLS) policies.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Extend existing profiles without dropping or overwriting any existing rows
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS mongol_faceit_id TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS discord_linked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS discord_id TEXT,
  ADD COLUMN IF NOT EXISTS discord_username TEXT,
  ADD COLUMN IF NOT EXISTS is_verified_player BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS equipped_badge_id TEXT,
  ADD COLUMN IF NOT EXISTS equipped_frame_id TEXT,
  ADD COLUMN IF NOT EXISTS equipped_decoration_id TEXT,
  ADD COLUMN IF NOT EXISTS showcase_trophy_ids TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS coins INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 1. Player Levels & XP Progression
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
  source_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_xp_transactions_source_key UNIQUE (source_key)
);
CREATE INDEX IF NOT EXISTS idx_xp_transactions_player ON public.xp_transactions(player_id, created_at DESC);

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
  CONSTRAINT uq_player_mission_period UNIQUE (player_id, mission_id, period_key)
);
CREATE INDEX IF NOT EXISTS idx_player_missions_lookup ON public.player_missions(player_id, period_key);

-- 2. Inventory & Awards (Badges, Frames, Trophies, Medals, Seasonal, Decorations)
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
  CONSTRAINT uq_player_inventory_item UNIQUE (player_id, item_id)
);
CREATE INDEX IF NOT EXISTS idx_player_inventory_player ON public.player_inventory(player_id);

-- 3. Teams, Roles & Invitations
ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS achievements TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS team_role TEXT NOT NULL DEFAULT 'player' CHECK (team_role IN ('owner', 'captain', 'player'));

CREATE TABLE IF NOT EXISTS public.team_invitations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  inviter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invitee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_team_invitations_invitee ON public.team_invitations(invitee_id, status);

-- 4. Tournaments (8/16/32 teams, Single & Double Elimination, Solo & Team)
ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS logo_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rules TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS registration_deadline TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS bracket_type TEXT NOT NULL DEFAULT 'single_elimination' CHECK (bracket_type IN ('single_elimination', 'double_elimination')),
  ADD COLUMN IF NOT EXISTS registration_mode TEXT NOT NULL DEFAULT 'team' CHECK (registration_mode IN ('team', 'solo', 'both')),
  ADD COLUMN IF NOT EXISTS champion_team_id UUID NULL REFERENCES public.teams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS mvp_player_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL;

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
  team_a_id UUID NULL REFERENCES public.teams(id) ON DELETE SET NULL,
  team_b_id UUID NULL REFERENCES public.teams(id) ON DELETE SET NULL,
  winner_team_id UUID NULL REFERENCES public.teams(id) ON DELETE SET NULL,
  match_id UUID NULL REFERENCES public.matches(id) ON DELETE SET NULL,
  score_a INTEGER NULL,
  score_b INTEGER NULL,
  scheduled_at TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'live', 'completed'))
);
CREATE INDEX IF NOT EXISTS idx_tournament_matches_tour ON public.tournament_matches(tournament_id, round_index);

-- 5. Match Center, Evidence & Disputes
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS mvp_player_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS opponent_confirmed_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS season_id UUID NULL;

CREATE TABLE IF NOT EXISTS public.match_evidence (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  leaderboard_image_url TEXT NOT NULL,
  standoff_id_image_url TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_match_evidence_match ON public.match_evidence(match_id);

CREATE TABLE IF NOT EXISTS public.match_disputes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  raised_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolution_note TEXT NULL,
  resolved_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_match_disputes_status ON public.match_disputes(status, created_at DESC);

-- 6. Competitive Seasons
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
CREATE INDEX IF NOT EXISTS idx_season_players_elo ON public.season_players(season_id, final_elo DESC);

-- 7. Premium Subscriptions (Never auto-activated without verified payment or admin auth)
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('free', 'pending_payment', 'active', 'cancelled', 'expired')),
  payment_provider TEXT NOT NULL DEFAULT 'manual_admin',
  payment_reference TEXT UNIQUE NOT NULL,
  amount_mnt INTEGER NOT NULL DEFAULT 0,
  authorized_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  starts_at TIMESTAMPTZ NULL,
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_player ON public.subscriptions(player_id, status);

-- 8. Friends, Requests, Conversations & Private Messages
CREATE TABLE IF NOT EXISTS public.friend_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  from_player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_friend_req_diff CHECK (from_player_id <> to_player_id),
  CONSTRAINT uq_friend_request_pair UNIQUE (from_player_id, to_player_id)
);

CREATE TABLE IF NOT EXISTS public.friendships (
  player_a_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  player_b_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_a_id, player_b_id),
  CONSTRAINT chk_friendship_order CHECK (player_a_id < player_b_id)
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  participant_a_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  participant_b_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_conversation_participants UNIQUE (participant_a_id, participant_b_id)
);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON public.messages(conversation_id, created_at ASC);

-- 9. Game Account Verification (Separate from Discord OAuth)
CREATE TABLE IF NOT EXISTS public.player_verifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mongol_faceit_id TEXT NOT NULL,
  standoff_id TEXT NOT NULL,
  verification_code TEXT NOT NULL,
  proof_image_url TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'in_game_screenshot',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewer_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_player_verifications_status ON public.player_verifications(status, created_at DESC);

-- 10. Admin Audit Logs
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_time ON public.admin_audit_logs(created_at DESC);

-- Enable RLS across all new tables
ALTER TABLE public.player_levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public catalog / leaderboard read policies
CREATE POLICY "Public player levels readable" ON public.player_levels FOR SELECT USING (TRUE);
CREATE POLICY "Public missions readable" ON public.missions FOR SELECT USING (TRUE);
CREATE POLICY "Public inventory catalog readable" ON public.inventory_items FOR SELECT USING (TRUE);
CREATE POLICY "Public player inventory readable" ON public.player_inventory FOR SELECT USING (TRUE);
CREATE POLICY "Public seasons readable" ON public.seasons FOR SELECT USING (TRUE);
CREATE POLICY "Public season standings readable" ON public.season_players FOR SELECT USING (TRUE);
CREATE POLICY "Public tournament teams readable" ON public.tournament_teams FOR SELECT USING (TRUE);
CREATE POLICY "Public tournament matches readable" ON public.tournament_matches FOR SELECT USING (TRUE);

-- User-scoped private read policies
CREATE POLICY "Own XP transactions readable" ON public.xp_transactions FOR SELECT USING (auth.uid() = player_id);
CREATE POLICY "Own mission progress readable" ON public.player_missions FOR SELECT USING (auth.uid() = player_id);
CREATE POLICY "Own subscriptions readable" ON public.subscriptions FOR SELECT USING (auth.uid() = player_id);
CREATE POLICY "Own verification history readable" ON public.player_verifications FOR SELECT USING (auth.uid() = player_id);
CREATE POLICY "Own team invitations readable" ON public.team_invitations FOR SELECT USING (auth.uid() = invitee_id OR auth.uid() = inviter_id);

-- Friends & Private Messaging strict participant-only RLS
CREATE POLICY "Own friend requests readable" ON public.friend_requests
  FOR SELECT USING (auth.uid() = from_player_id OR auth.uid() = to_player_id);
CREATE POLICY "Own friendships readable" ON public.friendships
  FOR SELECT USING (auth.uid() = player_a_id OR auth.uid() = player_b_id);
CREATE POLICY "Conversation participants only read conversations" ON public.conversations
  FOR SELECT USING (auth.uid() = participant_a_id OR auth.uid() = participant_b_id);
CREATE POLICY "Conversation participants only read messages" ON public.messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (c.participant_a_id = auth.uid() OR c.participant_b_id = auth.uid())
    )
  );
CREATE POLICY "Conversation participants only send messages" ON public.messages
  FOR INSERT WITH CHECK (
    auth.uid() = sender_id AND
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (c.participant_a_id = auth.uid() OR c.participant_b_id = auth.uid())
    )
  );

-- Staff-only audit logs
CREATE POLICY "Staff only read audit logs" ON public.admin_audit_logs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'moderator')
    )
  );
