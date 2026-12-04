import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserProfile, RegisteredAccount } from '../lib/types';
import { 
  getUserProfile, 
  saveUserProfile, 
  getActiveUserId, 
  setActiveUserId,
  findRegisteredAccount,
  saveRegisteredAccount,
  hashPassword,
  getInitialUserTopics,
  getAllCourses,
  getAllVideoClasses,
  populateLocalFromCloud,
  gatherUserCloudData
} from '../lib/storage';
import { 
  fetchUserDataFromCloud, 
  saveUserToCloud, 
  verifyCloudLogin, 
  UserCloudRecord,
  checkSupabaseHealth
} from '../lib/supabaseSync';

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isDemoMode: boolean;
  login: (identifier: string, pass: string) => Promise<{ error?: string }>;
  signup: (identifier: string, pass: string, fullName: string) => Promise<{ error?: string }>;
  logout: () => Promise<void>;
  updateProfile: (profile: Partial<UserProfile>) => void;
  syncWithCloud: () => Promise<{ success: boolean; error?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(!isSupabaseConfigured());

  // Helper to normalize phone / email for Supabase background sync
  const getAuthEmail = (identifier: string): string => {
    const trimmed = identifier.trim().toLowerCase();
    if (trimmed.includes('@')) return trimmed;
    const cleanPhone = trimmed.replace(/[^\d]/g, '');
    return `${cleanPhone || 'user'}@bankprep.app`;
  };

  useEffect(() => {
    const currentId = getActiveUserId();
    
    // If user explicitly logged out or fresh session
    if (currentId === 'usr_logged_out' || !currentId) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    // Load user profile for active user ID immediately
    const profile = getUserProfile();
    setUser(profile);
    setIsLoading(false);

    // If Supabase is connected, fetch background cloud updates to sync cross-device progress
    if (isSupabaseConfigured()) {
      setIsDemoMode(false);
      
      if (currentId && !currentId.endsWith('_default')) {
        fetchUserDataFromCloud(currentId).then(cloudRecord => {
          if (cloudRecord) {
            populateLocalFromCloud(cloudRecord);
            const fresh = getUserProfile();
            setUser({ ...fresh });
          }
        }).catch(() => {});
      }

      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user && (!profile.email || !profile.email.includes('@'))) {
          profile.email = session.user.email || profile.email;
          setUser({ ...profile });
        }
      });
    }
  }, []);

  const login = async (identifier: string, pass: string): Promise<{ error?: string }> => {
    const trimmedId = identifier.trim();
    if (!trimmedId || !pass) {
      return { error: 'Please enter your email or phone number and password.' };
    }

    // Quick demo login bypass
    if (trimmedId.toLowerCase() === 'aspirant@bankprep.internal' || trimmedId.toLowerCase() === 'demo') {
      setActiveUserId('usr_default');
      const profile = getUserProfile();
      setUser(profile);
      return {};
    }

    const inputHash = await hashPassword(pass);

    // 1. Check local registered accounts first (instant login if previously logged in on this browser)
    const localAccount = findRegisteredAccount(trimmedId);
    if (localAccount) {
      if (localAccount.passwordHash === inputHash) {
        // Switch to this user's isolated data store
        setActiveUserId(localAccount.id);
        const profile = getUserProfile();
        profile.fullName = localAccount.fullName || profile.fullName;
        if (localAccount.email) profile.email = localAccount.email;
        if (localAccount.phone) profile.phone = localAccount.phone;
        saveUserProfile(profile);
        setUser(profile);

        // Fetch newest data from Supabase in background
        if (isSupabaseConfigured()) {
          fetchUserDataFromCloud(localAccount.id).then(cloudRecord => {
            if (cloudRecord) {
              populateLocalFromCloud(cloudRecord);
              const fresh = getUserProfile();
              setUser({ ...fresh });
            }
          }).catch(() => {});
        }

        return {};
      } else {
        return { error: 'Incorrect password. Please verify and try again.' };
      }
    }

    // 2. Multi-Device Cloud Verification: Look up user in Supabase cloud database
    if (isSupabaseConfigured()) {
      const cloudRes = await verifyCloudLogin(trimmedId, inputHash);
      if (cloudRes.success && cloudRes.record) {
        const cloudRecord = cloudRes.record;
        // Populate this browser's local store with all cloud data (topics, videos with dates, notes, etc.)
        populateLocalFromCloud(cloudRecord);
        setActiveUserId(cloudRecord.user_id);

        const profile = getUserProfile();
        setUser(profile);
        return {};
      } else if (cloudRes.error && cloudRes.error.includes('Incorrect password')) {
        return { error: 'Incorrect password. Please verify and try again.' };
      }

      // 3. Optional Supabase Auth fallback
      const authEmail = getAuthEmail(trimmedId);
      const { error: sbError, data } = await supabase.auth.signInWithPassword({
        email: authEmail,
        password: pass
      });

      if (!sbError && data?.user) {
        const userId = data.user.id;
        setActiveUserId(userId);

        const newAcc: RegisteredAccount = {
          id: userId,
          identifier: trimmedId,
          email: trimmedId.includes('@') ? trimmedId : undefined,
          phone: !trimmedId.includes('@') ? trimmedId : undefined,
          passwordHash: inputHash,
          fullName: data.user.user_metadata?.full_name || trimmedId.split('@')[0],
          createdAt: new Date().toISOString()
        };
        saveRegisteredAccount(newAcc);

        const profile = getUserProfile();
        profile.id = userId;
        profile.fullName = newAcc.fullName;
        if (newAcc.email) profile.email = newAcc.email;
        if (newAcc.phone) profile.phone = newAcc.phone;
        saveUserProfile(profile);
        setUser(profile);
        return {};
      }
    }

    return { 
      error: 'No account found with this email or phone number. Click "Register" below to create your account in seconds!' 
    };
  };

  const signup = async (identifier: string, pass: string, fullName: string): Promise<{ error?: string }> => {
    const trimmedId = identifier.trim();
    const trimmedName = fullName.trim();

    if (!trimmedId) return { error: 'Please enter an email address or phone number.' };
    if (!trimmedName) return { error: 'Please enter your full name.' };
    if (!pass || pass.length < 6) return { error: 'Password must be at least 6 characters long.' };

    // Check if account already exists locally
    const existing = findRegisteredAccount(trimmedId);
    if (existing) {
      return { error: 'An account with this email or phone number already exists. Please log in directly.' };
    }

    // Determine type
    const isEmail = trimmedId.includes('@');
    const cleanPhone = trimmedId.replace(/[^\d]/g, '');

    if (!isEmail && cleanPhone.length < 10) {
      return { error: 'Please enter a valid 10-digit phone number or email address.' };
    }

    // Generate unique user ID
    const userId = isEmail 
      ? `usr_${trimmedId.toLowerCase().replace(/[^a-z0-9]/g, '_')}`
      : `usr_phone_${cleanPhone}`;

    const pwdHash = await hashPassword(pass);

    // Save registered account locally
    const newAccount: RegisteredAccount = {
      id: userId,
      identifier: trimmedId,
      email: isEmail ? trimmedId.toLowerCase() : undefined,
      phone: !isEmail ? trimmedId : undefined,
      passwordHash: pwdHash,
      fullName: trimmedName,
      createdAt: new Date().toISOString()
    };
    saveRegisteredAccount(newAccount);

    // Switch active user to this new user's namespace
    setActiveUserId(userId);

    // Create fresh isolated user profile
    const freshProfile: UserProfile = {
      id: userId,
      fullName: trimmedName,
      email: isEmail ? trimmedId.toLowerCase() : '',
      phone: !isEmail ? trimmedId : '',
      targetExam: 'SBI PO & IBPS PO',
      targetYear: 2026,
      preparationStartDate: new Date().toISOString().split('T')[0],
      durationDays: 120,
      dailyStudyHoursTarget: 6,
      dailyQuestionsTarget: 50,
      dailyVideosTarget: 3
    };
    saveUserProfile(freshProfile);
    setUser(freshProfile);

    // Save user to Supabase Cloud Database so other devices immediately recognize this user
    if (isSupabaseConfigured()) {
      const initialCloudRecord: UserCloudRecord = {
        user_id: userId,
        identifier: trimmedId,
        password_hash: pwdHash,
        full_name: trimmedName,
        profile: freshProfile,
        user_topics: getInitialUserTopics(),
        custom_topics: [],
        courses: getAllCourses(),
        video_classes: getAllVideoClasses(),
        practice_records: [],
        revision_records: [],
        study_tasks: [],
        notes: [],
        mock_tests: [],
        daily_goals: {}
      };

      saveUserToCloud(initialCloudRecord).catch(err => {
        console.warn('Initial cloud record save notice:', err);
      });

      // Background Supabase auth creation
      const authEmail = getAuthEmail(trimmedId);
      supabase.auth.signUp({
        email: authEmail,
        password: pass,
        options: { data: { full_name: trimmedName, phone_or_email: trimmedId } }
      }).catch(err => {
        console.warn('Supabase background signup notice:', err);
      });
    }

    return {};
  };

  const logout = async () => {
    if (isSupabaseConfigured()) {
      try {
        await supabase.auth.signOut();
      } catch (e) {}
    }
    setActiveUserId('usr_logged_out');
    setUser(null);
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    const updated = saveUserProfile(updates);
    setUser(updated);
  };

  const syncWithCloud = async (): Promise<{ success: boolean; error?: string }> => {
    const currentId = getActiveUserId();
    if (!currentId || currentId.endsWith('_default') || currentId.endsWith('_logged_out')) {
      return { success: false, error: 'No active student account logged in.' };
    }

    try {
      const cloudData = gatherUserCloudData(currentId);
      const saved = await saveUserToCloud(cloudData);
      if (!saved) {
        return { success: false, error: 'Could not sync to Supabase. Please ensure the database table is created.' };
      }
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Sync failed.' };
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      isDemoMode,
      login,
      signup,
      logout,
      updateProfile,
      syncWithCloud
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
