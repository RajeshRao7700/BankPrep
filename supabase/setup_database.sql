-- ============================================================================
-- BankPrep - Instant Multi-Device Cloud Sync Database Setup for Supabase
-- Run this in your Supabase Project SQL Editor (https://supabase.com/dashboard/project/lxfcsditgzoudnjbxett/sql)
-- Takes only 5 seconds to run.
-- ============================================================================

-- 1. Create the master bankprep_user_data sync table
CREATE TABLE IF NOT EXISTS public.bankprep_user_data (
    user_id TEXT PRIMARY KEY,
    identifier TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL DEFAULT 'Aspirant',
    profile JSONB NOT NULL DEFAULT '{}'::jsonb,
    user_topics JSONB NOT NULL DEFAULT '{}'::jsonb,
    custom_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
    courses JSONB NOT NULL DEFAULT '{}'::jsonb,
    video_classes JSONB NOT NULL DEFAULT '{}'::jsonb,
    practice_records JSONB NOT NULL DEFAULT '[]'::jsonb,
    revision_records JSONB NOT NULL DEFAULT '[]'::jsonb,
    study_tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes JSONB NOT NULL DEFAULT '[]'::jsonb,
    mock_tests JSONB NOT NULL DEFAULT '[]'::jsonb,
    daily_goals JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Create index on identifier for fast multi-device logins
CREATE INDEX IF NOT EXISTS idx_bankprep_user_data_identifier ON public.bankprep_user_data (lower(identifier));

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.bankprep_user_data ENABLE ROW LEVEL SECURITY;

-- 4. Create RLS policies allowing seamless access for students across devices
DROP POLICY IF EXISTS "Allow public read for authentication" ON public.bankprep_user_data;
CREATE POLICY "Allow public read for authentication" 
ON public.bankprep_user_data 
FOR SELECT 
USING (true);

DROP POLICY IF EXISTS "Allow public insert for user signup" ON public.bankprep_user_data;
CREATE POLICY "Allow public insert for user signup" 
ON public.bankprep_user_data 
FOR INSERT 
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update user data" ON public.bankprep_user_data;
CREATE POLICY "Allow update user data" 
ON public.bankprep_user_data 
FOR UPDATE 
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete user data" ON public.bankprep_user_data;
CREATE POLICY "Allow delete user data" 
ON public.bankprep_user_data 
FOR DELETE 
USING (true);

-- 5. Grant access permissions to Supabase roles
GRANT ALL ON TABLE public.bankprep_user_data TO anon;
GRANT ALL ON TABLE public.bankprep_user_data TO authenticated;
GRANT ALL ON TABLE public.bankprep_user_data TO service_role;
