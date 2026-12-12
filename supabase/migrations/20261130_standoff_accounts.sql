-- MONGOL FACEIT — Standoff 2 Account Linking Table & Row-Level Security (RLS)
-- Safe, non-destructive migration for public.standoff_accounts

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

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

ALTER TABLE public.standoff_accounts ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.standoff_accounts DROP CONSTRAINT IF EXISTS standoff_accounts_verified_status_check;
ALTER TABLE public.standoff_accounts ADD CONSTRAINT standoff_accounts_verified_status_check CHECK (verified_status IN ('verified', 'unverified', 'demo'));
ALTER TABLE public.standoff_accounts DROP CONSTRAINT IF EXISTS standoff_accounts_source_type_check;
ALTER TABLE public.standoff_accounts ADD CONSTRAINT standoff_accounts_source_type_check CHECK (source_type IN ('provider', 'demo', 'manual'));

CREATE INDEX IF NOT EXISTS idx_standoff_accounts_user_id ON public.standoff_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_standoff_accounts_game_uid ON public.standoff_accounts(game_uid);

ALTER TABLE public.standoff_accounts ENABLE ROW LEVEL SECURITY;

-- Users can view linked account cards on public profiles, but can only manage their own row.
DROP POLICY IF EXISTS "standoff_accounts_select_public" ON public.standoff_accounts;
CREATE POLICY "standoff_accounts_select_public"
  ON public.standoff_accounts
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "standoff_accounts_insert_own" ON public.standoff_accounts;
CREATE POLICY "standoff_accounts_insert_own"
  ON public.standoff_accounts
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "standoff_accounts_update_own" ON public.standoff_accounts;
CREATE POLICY "standoff_accounts_update_own"
  ON public.standoff_accounts
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "standoff_accounts_delete_own" ON public.standoff_accounts;
CREATE POLICY "standoff_accounts_delete_own"
  ON public.standoff_accounts
  FOR DELETE
  USING (auth.uid() = user_id);
