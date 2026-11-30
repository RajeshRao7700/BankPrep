import { supabase, isSupabaseConfigured } from './supabase';
import { 
  UserProfile, 
  UserTopicState, 
  TopicCourseConfig, 
  VideoClassItem, 
  PracticeRecord, 
  RevisionRecord, 
  StudyTask, 
  NoteItem, 
  MockTestRecord, 
  DailyGoal, 
  SyllabusTopic,
  RegisteredAccount
} from './types';

export interface UserCloudRecord {
  user_id: string;
  identifier: string;
  password_hash: string;
  full_name: string;
  profile: UserProfile;
  user_topics: Record<string, UserTopicState>;
  custom_topics: SyllabusTopic[];
  courses: Record<string, TopicCourseConfig>;
  video_classes: Record<string, VideoClassItem[]>;
  practice_records: PracticeRecord[];
  revision_records: RevisionRecord[];
  study_tasks: StudyTask[];
  notes: NoteItem[];
  mock_tests: MockTestRecord[];
  daily_goals: Record<string, DailyGoal>;
  created_at?: string;
  updated_at?: string;
}

export interface SupabaseHealthStatus {
  isConfigured: boolean;
  isConnected: boolean;
  tableReady: boolean;
  error?: string;
}

export const SETUP_SQL_SCRIPT = `-- ============================================================================
-- BankPrep - Instant Cloud Sync Database Setup for Supabase
-- Run this script in your Supabase SQL Editor (takes 5 seconds)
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
`;

// In-memory cache for health status
let cachedHealth: SupabaseHealthStatus | null = null;
let lastHealthCheck = 0;

/**
 * Checks whether Supabase is configured and whether public.bankprep_user_data table exists.
 */
export async function checkSupabaseHealth(forceRefresh = false): Promise<SupabaseHealthStatus> {
  if (!isSupabaseConfigured()) {
    return {
      isConfigured: false,
      isConnected: false,
      tableReady: false,
      error: 'Supabase URL or Key not set in environment or settings.'
    };
  }

  const now = Date.now();
  if (!forceRefresh && cachedHealth && (now - lastHealthCheck < 15000)) {
    return cachedHealth;
  }

  try {
    const { data, error } = await supabase
      .from('bankprep_user_data')
      .select('user_id')
      .limit(1);

    if (error) {
      if (error.code === 'PGRST205' || error.message.includes('Could not find the table')) {
        cachedHealth = {
          isConfigured: true,
          isConnected: true,
          tableReady: false,
          error: "Table 'public.bankprep_user_data' does not exist in your Supabase database. Run setup SQL."
        };
      } else {
        cachedHealth = {
          isConfigured: true,
          isConnected: false,
          tableReady: false,
          error: error.message
        };
      }
    } else {
      cachedHealth = {
        isConfigured: true,
        isConnected: true,
        tableReady: true
      };
    }
  } catch (err: any) {
    cachedHealth = {
      isConfigured: true,
      isConnected: false,
      tableReady: false,
      error: err?.message || 'Network error connecting to Supabase.'
    };
  }

  lastHealthCheck = now;
  return cachedHealth;
}

/**
 * Fetches user cloud record from Supabase by identifier (email or phone) or user_id.
 */
export async function fetchUserDataFromCloud(identifierOrUserId: string): Promise<UserCloudRecord | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const trimmed = identifierOrUserId.trim();
    const lower = trimmed.toLowerCase();

    // Query by identifier (case-insensitive) or user_id
    const { data, error } = await supabase
      .from('bankprep_user_data')
      .select('*')
      .or(`identifier.ilike.${lower},user_id.eq.${trimmed}`)
      .limit(1);

    if (error || !data || data.length === 0) {
      return null;
    }

    return data[0] as UserCloudRecord;
  } catch (e) {
    console.error('Error fetching user data from Supabase:', e);
    return null;
  }
}

/**
 * Registers or updates a user in Supabase cloud database.
 */
export async function saveUserToCloud(record: Partial<UserCloudRecord> & { user_id: string; identifier?: string }): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  try {
    const payload = {
      ...record,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase
      .from('bankprep_user_data')
      .upsert(payload, { onConflict: 'user_id' });

    if (error) {
      console.warn('Supabase upsert warning:', error.message);
      return false;
    }

    return true;
  } catch (e) {
    console.error('Supabase cloud sync exception:', e);
    return false;
  }
}

/**
 * Verifies credentials in Supabase cloud for multi-device cross-login.
 */
export async function verifyCloudLogin(
  identifier: string, 
  passwordHash: string
): Promise<{ success: boolean; record?: UserCloudRecord; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  try {
    const trimmed = identifier.trim().toLowerCase();
    const cleanPhone = trimmed.replace(/[^\d+]/g, '');

    // Search for account in Supabase database
    const { data, error } = await supabase
      .from('bankprep_user_data')
      .select('*')
      .limit(100);

    if (error) {
      if (error.code === 'PGRST205' || error.message.includes('Could not find the table')) {
        return { 
          success: false, 
          error: 'Supabase Database Setup Required: The "bankprep_user_data" table has not been created in your Supabase project yet. Please click "Setup Cloud DB" above to copy the 5-second SQL setup script and run it in your Supabase SQL editor.' 
        };
      }
      return { success: false, error: `Supabase database error: ${error.message}` };
    }

    if (!data || data.length === 0) {
      return { success: false, error: 'No account found with this email or phone number in cloud database.' };
    }

    // Find account by matching identifier, email, or cleaned phone number
    const matched = data.find((r: any) => {
      const recId = (r.identifier || '').toLowerCase();
      const recPhone = (r.identifier || '').replace(/[^\d+]/g, '');
      return recId === trimmed || (cleanPhone.length > 5 && recPhone === cleanPhone);
    });

    if (!matched) {
      return { success: false, error: 'No account found with this email or phone number.' };
    }

    if (matched.password_hash !== passwordHash) {
      return { success: false, error: 'Incorrect password. Please verify and try again.' };
    }

    return { success: true, record: matched as UserCloudRecord };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Login verification failed.' };
  }
}

// Debounce timer for background syncing
let syncTimer: any = null;

/**
 * Pushes all local data for a user to Supabase with debounce.
 */
export function debouncedCloudSync(userId: string, getDataFn: () => Partial<UserCloudRecord>, delayMs = 800): void {
  if (syncTimer) {
    clearTimeout(syncTimer);
  }

  syncTimer = setTimeout(async () => {
    try {
      const data = getDataFn();
      if (!data) return;
      await saveUserToCloud({
        ...data,
        user_id: userId
      });
    } catch (e) {
      console.warn('Debounced cloud sync skipped:', e);
    }
  }, delayMs);
}
