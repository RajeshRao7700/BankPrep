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
  AppSettings,
  TopicStatus,
  SyllabusTopic,
  SubjectCode,
  RegisteredAccount,
  DailyRoutineTask,
  DailyRoutineStore,
  DailyRoutineCompletion
} from './types';
import { PREDEFINED_SYLLABUS } from './defaultData';
import { debouncedCloudSync, UserCloudRecord, saveUserToCloud } from './supabaseSync';
import {
  addDays,
  buildStarterRoutineTasks,
  getLocalTodayYmd,
  scheduleForDate,
  toMinutes
} from './routineSchedule';

export const CURRENT_USER_KEY = 'bankprep_active_user_id';
export const REGISTERED_USERS_KEY = 'bankprep_registered_users';

export const STORAGE_KEYS = {
  PROFILE: 'bankprep_profile',
  USER_TOPICS: 'bankprep_user_topics',
  CUSTOM_TOPICS: 'bankprep_custom_topics',
  COURSES: 'bankprep_courses',
  VIDEO_CLASSES: 'bankprep_video_classes',
  PRACTICE: 'bankprep_practice_records',
  REVISIONS: 'bankprep_revisions',
  TASKS: 'bankprep_study_tasks',
  NOTES: 'bankprep_notes',
  MOCK_TESTS: 'bankprep_mock_tests',
  DAILY_GOALS: 'bankprep_daily_goals',
  DAILY_ROUTINE: 'bankprep_daily_routine',
  SETTINGS: 'bankprep_settings',
};

// Active user scoping helper
export function getActiveUserId(): string {
  try {
    const id = localStorage.getItem(CURRENT_USER_KEY);
    if (id && id.trim()) return id.trim();
  } catch (e) {}
  return 'usr_default';
}

export function setActiveUserId(userId: string): void {
  try {
    localStorage.setItem(CURRENT_USER_KEY, userId.trim());
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bankprep_syllabus_updated'));
    }
  } catch (e) {}
}

function getUserScopedKey(key: string): string {
  // Global settings and registered users index should not be user-scoped
  if (key === STORAGE_KEYS.SETTINGS || key === REGISTERED_USERS_KEY || key === CURRENT_USER_KEY) {
    return key;
  }
  const userId = getActiveUserId();
  return `${key}_${userId}`;
}

// Registered accounts store
export function getRegisteredAccounts(): RegisteredAccount[] {
  try {
    const data = localStorage.getItem(REGISTERED_USERS_KEY);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    return [];
  }
}

export function saveRegisteredAccount(acc: RegisteredAccount): void {
  try {
    const accounts = getRegisteredAccounts();
    const filtered = accounts.filter(
      a => a.id !== acc.id && a.identifier.toLowerCase() !== acc.identifier.toLowerCase()
    );
    filtered.push(acc);
    localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(filtered));
    if (acc.id && !acc.id.endsWith('_logged_out') && !acc.id.endsWith('_default')) {
      debouncedCloudSync(acc.id, () => gatherUserCloudData(acc.id));
    }
  } catch (e) {
    console.error('Failed to save registered account', e);
  }
}

export function findRegisteredAccount(identifier: string): RegisteredAccount | undefined {
  const trimmed = identifier.trim().toLowerCase();
  const cleanedPhone = trimmed.replace(/[^\d+]/g, '');
  const accounts = getRegisteredAccounts();
  return accounts.find(a => 
    a.identifier.toLowerCase() === trimmed ||
    (a.email && a.email.toLowerCase() === trimmed) ||
    (a.phone && a.phone.replace(/[^\d+]/g, '') === cleanedPhone && cleanedPhone.length > 5)
  );
}

// Secure client-side password hashing
export async function hashPassword(password: string): Promise<string> {
  try {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(password + "_bankprep_salt_v1");
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (e) {}
  return btoa(encodeURIComponent(password + "_bankprep_salt_v1"));
}

// Helper to safely get from localStorage with multi-user isolation
function getLocal<T>(key: string, fallback: T): T {
  try {
    const scopedKey = getUserScopedKey(key);
    const data = localStorage.getItem(scopedKey);
    if (data !== null) return JSON.parse(data);

    // Fallback for default user to legacy key if needed
    if (scopedKey.endsWith('_usr_default')) {
      const legacy = localStorage.getItem(key);
      if (legacy !== null) return JSON.parse(legacy);
    }

    return fallback;
  } catch (e) {
    return fallback;
  }
}

// Helper to safely set in localStorage with multi-user isolation
function setLocal<T>(key: string, value: T): void {
  try {
    const scopedKey = getUserScopedKey(key);
    localStorage.setItem(scopedKey, JSON.stringify(value));

    // Automatically trigger cloud sync for active user mutations
    if (scopedKey.includes('_usr_') && !scopedKey.endsWith('_usr_logged_out') && !scopedKey.endsWith('_usr_default')) {
      triggerCloudSync();
    }
  } catch (e) {
    console.error('Failed to save to localStorage', e);
  }
}

export function gatherUserCloudData(userId: string): UserCloudRecord {
  const parseOr = <T>(k: string, fallback: T): T => {
    try {
      const v = localStorage.getItem(`${k}_${userId}`);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  };

  const account = getRegisteredAccounts().find(a => a.id === userId);
  const identifier = account?.identifier || account?.email || account?.phone || userId;
  const fullName = account?.fullName || 'Aspirant';
  const pwdHash = account?.passwordHash || '';

  const dailyGoals = parseOr<Record<string, any>>(STORAGE_KEYS.DAILY_GOALS, {});
  const dailyRoutine = parseOr<DailyRoutineStore | null>(STORAGE_KEYS.DAILY_ROUTINE, null);
  if (dailyRoutine) {
    dailyGoals.__routine_v1 = dailyRoutine;
  }

  const expBudgets = parseOr<Record<string, any> | null>('bankprep_expense_budgets', null);
  const expItems = parseOr<any[] | null>('bankprep_expenses', null);
  const expCats = parseOr<string[] | null>('bankprep_expense_categories', null);
  if (expBudgets || expItems || expCats) {
    dailyGoals.__expenses_v1 = {
      budgets: expBudgets || {},
      expenses: expItems || [],
      categories: expCats || []
    };
  }

  return {
    user_id: userId,
    identifier,
    password_hash: pwdHash,
    full_name: fullName,
    profile: parseOr<UserProfile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE),
    user_topics: parseOr<Record<string, UserTopicState>>(STORAGE_KEYS.USER_TOPICS, {}),
    custom_topics: parseOr<SyllabusTopic[]>(STORAGE_KEYS.CUSTOM_TOPICS, []),
    courses: parseOr<Record<string, TopicCourseConfig>>(STORAGE_KEYS.COURSES, {}),
    video_classes: parseOr<Record<string, VideoClassItem[]>>(STORAGE_KEYS.VIDEO_CLASSES, {}),
    practice_records: parseOr<PracticeRecord[]>(STORAGE_KEYS.PRACTICE, []),
    revision_records: parseOr<RevisionRecord[]>(STORAGE_KEYS.REVISIONS, []),
    study_tasks: parseOr<StudyTask[]>(STORAGE_KEYS.TASKS, []),
    notes: parseOr<NoteItem[]>(STORAGE_KEYS.NOTES, []),
    mock_tests: parseOr<MockTestRecord[]>(STORAGE_KEYS.MOCK_TESTS, []),
    daily_goals: dailyGoals
  };
}

export function populateLocalFromCloud(cloudRecord: UserCloudRecord): void {
  const userId = cloudRecord.user_id;
  if (!userId) return;

  try {
    if (cloudRecord.profile) {
      localStorage.setItem(`${STORAGE_KEYS.PROFILE}_${userId}`, JSON.stringify(cloudRecord.profile));
    }
    if (cloudRecord.user_topics) {
      localStorage.setItem(`${STORAGE_KEYS.USER_TOPICS}_${userId}`, JSON.stringify(cloudRecord.user_topics));
    }
    if (cloudRecord.custom_topics) {
      localStorage.setItem(`${STORAGE_KEYS.CUSTOM_TOPICS}_${userId}`, JSON.stringify(cloudRecord.custom_topics));
    }
    if (cloudRecord.courses) {
      localStorage.setItem(`${STORAGE_KEYS.COURSES}_${userId}`, JSON.stringify(cloudRecord.courses));
    }
    if (cloudRecord.video_classes) {
      localStorage.setItem(`${STORAGE_KEYS.VIDEO_CLASSES}_${userId}`, JSON.stringify(cloudRecord.video_classes));
    }
    if (cloudRecord.practice_records) {
      localStorage.setItem(`${STORAGE_KEYS.PRACTICE}_${userId}`, JSON.stringify(cloudRecord.practice_records));
    }
    if (cloudRecord.revision_records) {
      localStorage.setItem(`${STORAGE_KEYS.REVISIONS}_${userId}`, JSON.stringify(cloudRecord.revision_records));
    }
    if (cloudRecord.study_tasks) {
      localStorage.setItem(`${STORAGE_KEYS.TASKS}_${userId}`, JSON.stringify(cloudRecord.study_tasks));
    }
    if (cloudRecord.notes) {
      localStorage.setItem(`${STORAGE_KEYS.NOTES}_${userId}`, JSON.stringify(cloudRecord.notes));
    }
    if (cloudRecord.mock_tests) {
      localStorage.setItem(`${STORAGE_KEYS.MOCK_TESTS}_${userId}`, JSON.stringify(cloudRecord.mock_tests));
    }
    if (cloudRecord.daily_goals) {
      const goalsCopy: Record<string, any> = { ...cloudRecord.daily_goals };
      if (goalsCopy.__routine_v1) {
        localStorage.setItem(`${STORAGE_KEYS.DAILY_ROUTINE}_${userId}`, JSON.stringify(goalsCopy.__routine_v1));
        delete goalsCopy.__routine_v1;
      }
      if (goalsCopy.__expenses_v1) {
        if (goalsCopy.__expenses_v1.budgets) {
          localStorage.setItem(`bankprep_expense_budgets_${userId}`, JSON.stringify(goalsCopy.__expenses_v1.budgets));
        }
        if (goalsCopy.__expenses_v1.expenses) {
          localStorage.setItem(`bankprep_expenses_${userId}`, JSON.stringify(goalsCopy.__expenses_v1.expenses));
        }
        if (goalsCopy.__expenses_v1.categories) {
          localStorage.setItem(`bankprep_expense_categories_${userId}`, JSON.stringify(goalsCopy.__expenses_v1.categories));
        }
        delete goalsCopy.__expenses_v1;
      }
      localStorage.setItem(`${STORAGE_KEYS.DAILY_GOALS}_${userId}`, JSON.stringify(goalsCopy));
    }

    // Cache registered account locally so offline logins work seamlessly
    const regAccount: RegisteredAccount = {
      id: userId,
      identifier: cloudRecord.identifier,
      email: cloudRecord.identifier?.includes('@') ? cloudRecord.identifier : undefined,
      phone: !cloudRecord.identifier?.includes('@') ? cloudRecord.identifier : undefined,
      fullName: cloudRecord.full_name || cloudRecord.profile?.fullName || 'Aspirant',
      passwordHash: cloudRecord.password_hash || '',
      createdAt: cloudRecord.created_at || new Date().toISOString()
    };
    saveRegisteredAccount(regAccount);

    // Notify UI components
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bankprep_data_updated'));
    }
  } catch (e) {
    console.error('Failed to populate local storage from cloud data:', e);
  }
}

export function triggerCloudSync(): void {
  const userId = getActiveUserId();
  if (!userId || userId === 'usr_logged_out' || userId === 'usr_default') {
    return;
  }
  debouncedCloudSync(userId, () => gatherUserCloudData(userId));
}

// Default profile
export const DEFAULT_PROFILE: UserProfile = {
  id: 'usr-default-01',
  email: 'aspirant@bankprep.internal',
  fullName: 'Banking Aspirant',
  targetExam: 'SBI PO & IBPS PO',
  targetYear: 2026,
  preparationStartDate: new Date().toISOString().split('T')[0],
  durationDays: 120,
  dailyStudyHoursTarget: 6,
  dailyQuestionsTarget: 50,
  dailyVideosTarget: 3,
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  weeklyStructure: {
    'Monday': 'Concept Video Lectures + Basic Practice',
    'Tuesday': 'Concept Video Lectures + Intermediate Practice',
    'Wednesday': 'High-Yield Arithmetic & Puzzles Drilling',
    'Thursday': 'English Reading & Grammar Rules Mastery',
    'Friday': 'Speed Drills & Time-Bound Practice',
    'Saturday': 'Backlog Clearance & Mixed Topic Practice',
    'Sunday': 'Full-Length / Sectional Mock Test & In-Depth Analysis'
  }
};

// Custom topics management
export function getCustomTopics(): SyllabusTopic[] {
  return getLocal<SyllabusTopic[]>(STORAGE_KEYS.CUSTOM_TOPICS, []);
}

export function getAllSyllabusTopics(): SyllabusTopic[] {
  const custom = getCustomTopics();
  return [...PREDEFINED_SYLLABUS, ...custom];
}

export function getTopicById(topicId: string): SyllabusTopic | undefined {
  return getAllSyllabusTopics().find(t => t.id === topicId);
}

export function addCustomTopic(params: {
  name: string;
  subjectCode: SubjectCode;
  totalClasses?: number;
  defaultTargetQuestions?: number;
  courseName?: string;
  externalCourseUrl?: string;
  notes?: string;
}): SyllabusTopic {
  const custom = getCustomTopics();
  const all = getAllSyllabusTopics();

  const id = `cust-${params.subjectCode}-${Date.now()}`;
  const orderIndex = all.filter(t => t.subjectCode === params.subjectCode).length + 1;

  const newTopic: SyllabusTopic = {
    id,
    subjectCode: params.subjectCode,
    name: params.name.trim(),
    orderIndex,
    defaultTargetQuestions: Math.max(10, params.defaultTargetQuestions || 150),
    isCustom: true
  };

  custom.push(newTopic);
  setLocal(STORAGE_KEYS.CUSTOM_TOPICS, custom);

  // Initialize topic user state
  const allStates = getInitialUserTopics();
  allStates[id] = {
    topicId: id,
    status: 'Not Started',
    confidenceLevel: 1,
    targetQuestions: newTopic.defaultTargetQuestions,
    timeSpentMinutes: 0,
    updatedAt: new Date().toISOString()
  };
  setLocal(STORAGE_KEYS.USER_TOPICS, allStates);

  // Auto-generate video classes if configured
  const totalClasses = Math.max(0, params.totalClasses || 0);
  saveTopicCourseConfig(
    id,
    totalClasses,
    params.courseName || '',
    params.externalCourseUrl || '',
    params.notes || ''
  );

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bankprep_syllabus_updated'));
  }

  return newTopic;
}

export function deleteCustomTopic(topicId: string): boolean {
  let custom = getCustomTopics();
  const exists = custom.some(t => t.id === topicId);
  if (!exists) return false;

  custom = custom.filter(t => t.id !== topicId);
  setLocal(STORAGE_KEYS.CUSTOM_TOPICS, custom);

  // Remove associated courses
  const allCourses = getAllCourses();
  delete allCourses[topicId];
  setLocal(STORAGE_KEYS.COURSES, allCourses);

  // Remove video classes
  const allVideoClasses = getAllVideoClasses();
  delete allVideoClasses[topicId];
  setLocal(STORAGE_KEYS.VIDEO_CLASSES, allVideoClasses);

  // Remove topic state
  const allStates = getInitialUserTopics();
  delete allStates[topicId];
  setLocal(STORAGE_KEYS.USER_TOPICS, allStates);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bankprep_syllabus_updated'));
  }

  return true;
}

// Initialize topics state
export function getInitialUserTopics(): Record<string, UserTopicState> {
  const saved = getLocal<Record<string, UserTopicState>>(STORAGE_KEYS.USER_TOPICS, {});
  let hasChanges = false;
  const current: Record<string, UserTopicState> = { ...saved };

  const allTopics = getAllSyllabusTopics();
  const validIds = new Set(allTopics.map(t => t.id));

  // Remove obsolete predefined topic entries so totals stay accurate
  Object.keys(current).forEach(id => {
    if (!validIds.has(id)) {
      delete current[id];
      hasChanges = true;
    }
  });

  allTopics.forEach(topic => {
    if (!current[topic.id]) {
      hasChanges = true;
      current[topic.id] = {
        topicId: topic.id,
        status: 'Not Started',
        confidenceLevel: 1,
        targetQuestions: topic.defaultTargetQuestions,
        timeSpentMinutes: 0,
        updatedAt: new Date().toISOString()
      };
    }
  });

  if (hasChanges) {
    setLocal(STORAGE_KEYS.USER_TOPICS, current);
  }
  return current;
}

export function saveUserTopicState(topicId: string, updates: Partial<UserTopicState>): UserTopicState {
  const all = getInitialUserTopics();
  const existing = all[topicId] || {
    topicId,
    status: 'Not Started',
    confidenceLevel: 1,
    targetQuestions: 200,
    timeSpentMinutes: 0,
    updatedAt: new Date().toISOString()
  };

  const updated: UserTopicState = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString()
  };

  all[topicId] = updated;
  setLocal(STORAGE_KEYS.USER_TOPICS, all);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bankprep_syllabus_updated'));
  }
  return updated;
}

function buildNumberedVideoClasses(
  topicId: string,
  totalClasses: number,
  existingClasses: VideoClassItem[]
): VideoClassItem[] {
  const existingMap = new Map<number, VideoClassItem>();
  existingClasses.forEach(c => existingMap.set(c.classNumber, c));

  const newClasses: VideoClassItem[] = [];
  for (let i = 1; i <= totalClasses; i++) {
    if (existingMap.has(i)) {
      newClasses.push(existingMap.get(i)!);
    } else {
      newClasses.push({
        id: `vc-${topicId}-${i}-${Date.now()}`,
        topicId,
        classNumber: i,
        title: `Class ${i}`,
        isCompleted: false
      });
    }
  }
  return newClasses;
}

function ensureDefaultCoursesInitialized(): {
  courses: Record<string, TopicCourseConfig>;
  videoClasses: Record<string, VideoClassItem[]>;
} {
  const courses = { ...getLocal<Record<string, TopicCourseConfig>>(STORAGE_KEYS.COURSES, {}) };
  const videoClasses = { ...getLocal<Record<string, VideoClassItem[]>>(STORAGE_KEYS.VIDEO_CLASSES, {}) };

  const allTopics = getAllSyllabusTopics();
  const validIds = new Set(allTopics.map(t => t.id));
  let coursesChanged = false;
  let videosChanged = false;

  // Clean up obsolete predefined topics
  Object.keys(courses).forEach(id => {
    if (!validIds.has(id)) {
      delete courses[id];
      coursesChanged = true;
    }
  });
  Object.keys(videoClasses).forEach(id => {
    if (!validIds.has(id)) {
      delete videoClasses[id];
      videosChanged = true;
    }
  });

  const now = new Date().toISOString();
  PREDEFINED_SYLLABUS.forEach(topic => {
    if (topic.defaultTotalClasses && topic.defaultTotalClasses > 0 && !courses[topic.id]) {
      coursesChanged = true;
      videosChanged = true;
      courses[topic.id] = {
        topicId: topic.id,
        totalClasses: topic.defaultTotalClasses,
        courseName: '',
        externalCourseUrl: '',
        notes: '',
        updatedAt: now
      };
      videoClasses[topic.id] = buildNumberedVideoClasses(
        topic.id,
        topic.defaultTotalClasses,
        videoClasses[topic.id] || []
      );
    }
  });

  if (coursesChanged) {
    setLocal(STORAGE_KEYS.COURSES, courses);
  }
  if (videosChanged) {
    setLocal(STORAGE_KEYS.VIDEO_CLASSES, videoClasses);
  }

  return { courses, videoClasses };
}

// Courses and Video Classes Setup
export function getAllCourses(): Record<string, TopicCourseConfig> {
  return ensureDefaultCoursesInitialized().courses;
}

export function getAllVideoClasses(): Record<string, VideoClassItem[]> {
  return ensureDefaultCoursesInitialized().videoClasses;
}

/**
 * Saves a course configuration and automatically generates or adjusts 
 * the numbered video class list (Class 1 .. Class N) while PRESERVING completion status!
 */
export function saveTopicCourseConfig(
  topicId: string, 
  totalClasses: number, 
  courseName?: string, 
  externalCourseUrl?: string, 
  notes?: string
): { config: TopicCourseConfig; classes: VideoClassItem[] } {
  const allCourses = getAllCourses();
  const allVideoClasses = getAllVideoClasses();

  const config: TopicCourseConfig = {
    topicId,
    totalClasses: Math.max(0, totalClasses),
    courseName: courseName || '',
    externalCourseUrl: externalCourseUrl || '',
    notes: notes || '',
    updatedAt: new Date().toISOString()
  };
  allCourses[topicId] = config;
  setLocal(STORAGE_KEYS.COURSES, allCourses);

  // Preserve existing classes, create new ones if needed
  const newClasses = buildNumberedVideoClasses(
    topicId,
    config.totalClasses,
    allVideoClasses[topicId] || []
  );

  allVideoClasses[topicId] = newClasses;
  setLocal(STORAGE_KEYS.VIDEO_CLASSES, allVideoClasses);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bankprep_syllabus_updated'));
  }

  return { config, classes: newClasses };
}

// Date formatting helper: Returns DD-MM-YYYY (e.g. 25-11-2026)
export function formatDateDMY(isoStringOrDate?: string): string {
  if (!isoStringOrDate) return '';
  try {
    const d = new Date(isoStringOrDate);
    if (isNaN(d.getTime())) {
      const parts = isoStringOrDate.split('-');
      if (parts.length === 3 && parts[0].length === 4) {
        return `${parts[2]}-${parts[1]}-${parts[0]}`;
      }
      return isoStringOrDate;
    }
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  } catch (e) {
    return isoStringOrDate;
  }
}

export function toggleVideoClass(topicId: string, classNumber: number, customDate?: string): VideoClassItem | null {
  const allVideoClasses = getAllVideoClasses();
  const classes = allVideoClasses[topicId] || [];
  const target = classes.find(c => c.classNumber === classNumber);
  if (!target) return null;

  target.isCompleted = !target.isCompleted;
  target.completedAt = target.isCompleted 
    ? (customDate ? new Date(customDate).toISOString() : new Date().toISOString()) 
    : undefined;

  setLocal(STORAGE_KEYS.VIDEO_CLASSES, allVideoClasses);

  // If completing, update today's daily goal video count
  if (target.isCompleted) {
    incrementTodayGoal('completedVideos', 1);
  }

  // Auto-sync topic completion status & completion date
  const totalClasses = classes.length;
  const completedCount = classes.filter(c => c.isCompleted).length;
  const allTopicsState = getInitialUserTopics();
  const currentState = allTopicsState[topicId];

  if (totalClasses > 0 && completedCount === totalClasses) {
    const lastWatchedDate = target.completedAt || new Date().toISOString();
    saveUserTopicState(topicId, {
      status: 'Completed',
      completedDate: formatDateDMY(lastWatchedDate)
    });
  } else if (completedCount > 0) {
    if (currentState?.status === 'Not Started' || currentState?.status === 'Completed') {
      saveUserTopicState(topicId, { status: 'Learning', completedDate: undefined });
    }
  } else if (completedCount === 0 && currentState?.status === 'Completed') {
    saveUserTopicState(topicId, { status: 'Not Started', completedDate: undefined });
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bankprep_syllabus_updated'));
  }

  return target;
}

export function updateVideoClassMeta(
  topicId: string, 
  classNumber: number, 
  updates: { 
    title?: string; 
    notes?: string; 
    externalVideoUrl?: string;
    completedAt?: string;
    isCompleted?: boolean;
  }
): VideoClassItem | null {
  const allVideoClasses = getAllVideoClasses();
  const classes = allVideoClasses[topicId] || [];
  const target = classes.find(c => c.classNumber === classNumber);
  if (!target) return null;

  if (updates.title !== undefined) target.title = updates.title;
  if (updates.notes !== undefined) target.notes = updates.notes;
  if (updates.externalVideoUrl !== undefined) target.externalVideoUrl = updates.externalVideoUrl;

  if (updates.isCompleted !== undefined) {
    target.isCompleted = updates.isCompleted;
    if (updates.isCompleted && !target.completedAt) {
      target.completedAt = updates.completedAt ? new Date(updates.completedAt).toISOString() : new Date().toISOString();
    } else if (!updates.isCompleted) {
      target.completedAt = undefined;
    }
  }

  if (updates.completedAt !== undefined) {
    target.completedAt = updates.completedAt ? new Date(updates.completedAt).toISOString() : undefined;
    if (updates.completedAt) {
      target.isCompleted = true;
    }
  }

  setLocal(STORAGE_KEYS.VIDEO_CLASSES, allVideoClasses);

  // Check if topic is fully completed
  const totalClasses = classes.length;
  const completedCount = classes.filter(c => c.isCompleted).length;
  if (totalClasses > 0 && completedCount === totalClasses) {
    saveUserTopicState(topicId, {
      status: 'Completed',
      completedDate: formatDateDMY(target.completedAt || new Date().toISOString())
    });
  } else if (completedCount > 0) {
    const allTopicsState = getInitialUserTopics();
    const currentState = allTopicsState[topicId];
    if (currentState?.status === 'Not Started' || currentState?.status === 'Completed') {
      saveUserTopicState(topicId, { status: 'Learning', completedDate: undefined });
    }
  } else if (completedCount === 0) {
    const allTopicsState = getInitialUserTopics();
    if (allTopicsState[topicId]?.status === 'Completed') {
      saveUserTopicState(topicId, { status: 'Not Started', completedDate: undefined });
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bankprep_syllabus_updated'));
  }

  return target;
}

// Practice Records
export function getPracticeRecords(): PracticeRecord[] {
  return getLocal<PracticeRecord[]>(STORAGE_KEYS.PRACTICE, []);
}

export function addPracticeRecord(record: Omit<PracticeRecord, 'id' | 'createdAt'>): PracticeRecord {
  const records = getPracticeRecords();
  const newRecord: PracticeRecord = {
    ...record,
    id: `prac-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    createdAt: new Date().toISOString()
  };
  records.unshift(newRecord);
  setLocal(STORAGE_KEYS.PRACTICE, records);

  // Update topic time spent and today's daily goal
  const topics = getInitialUserTopics();
  if (topics[record.topicId]) {
    topics[record.topicId].timeSpentMinutes += (record.timeSpentMinutes || 0);
    setLocal(STORAGE_KEYS.USER_TOPICS, topics);
  }

  incrementTodayGoal('completedQuestions', record.attemptedQuestions);
  incrementTodayGoal('completedHours', (record.timeSpentMinutes || 0) / 60);

  return newRecord;
}

export function deletePracticeRecord(id: string): void {
  const records = getPracticeRecords().filter(r => r.id !== id);
  setLocal(STORAGE_KEYS.PRACTICE, records);
}

// Revision Records (Spaced Repetition)
export function getRevisionRecords(): RevisionRecord[] {
  return getLocal<RevisionRecord[]>(STORAGE_KEYS.REVISIONS, []);
}

export function scheduleStandardRevisions(topicId: string, baseDateStr?: string): RevisionRecord[] {
  const base = baseDateStr ? new Date(baseDateStr) : new Date();
  const intervals = [1, 3, 7, 15, 30]; // 1 day, 3 days, 7 days, 15 days, 30 days
  const existing = getRevisionRecords();

  const newRevisions: RevisionRecord[] = intervals.map((days, idx) => {
    const scheduled = new Date(base);
    scheduled.setDate(scheduled.getDate() + days);

    return {
      id: `rev-${topicId}-${idx + 1}-${Date.now()}`,
      topicId,
      revisionNumber: idx + 1,
      scheduledDate: scheduled.toISOString().split('T')[0],
      isCompleted: false,
      durationMinutes: 30,
      questionsSolved: 0,
      confidenceLevel: 3,
      createdAt: new Date().toISOString()
    };
  });

  const updated = [...newRevisions, ...existing];
  setLocal(STORAGE_KEYS.REVISIONS, updated);
  return newRevisions;
}

export function completeRevision(
  revisionId: string, 
  data: { durationMinutes: number; questionsSolved: number; confidenceLevel: number; notes?: string }
): void {
  const revisions = getRevisionRecords();
  const rev = revisions.find(r => r.id === revisionId);
  if (rev) {
    rev.isCompleted = true;
    rev.completedDate = new Date().toISOString().split('T')[0];
    rev.durationMinutes = data.durationMinutes;
    rev.questionsSolved = data.questionsSolved;
    rev.confidenceLevel = data.confidenceLevel;
    if (data.notes) rev.notes = data.notes;
    setLocal(STORAGE_KEYS.REVISIONS, revisions);

    incrementTodayGoal('completedRevisions', 1);
    incrementTodayGoal('completedHours', (data.durationMinutes || 0) / 60);
    if (data.questionsSolved) {
      incrementTodayGoal('completedQuestions', data.questionsSolved);
    }
  }
}

// Study Tasks (Study Planner)
export function getStudyTasks(): StudyTask[] {
  return getLocal<StudyTask[]>(STORAGE_KEYS.TASKS, []);
}

export function addStudyTask(task: Omit<StudyTask, 'id' | 'createdAt'>): StudyTask {
  const tasks = getStudyTasks();
  const newTask: StudyTask = {
    ...task,
    id: `task-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    createdAt: new Date().toISOString()
  };
  tasks.unshift(newTask);
  setLocal(STORAGE_KEYS.TASKS, tasks);
  return newTask;
}

export function getStudyTaskElapsedSeconds(task: StudyTask, nowMs = Date.now()): number {
  const base = task.elapsedSeconds || 0;
  if (!task.timerStartedAt) return base;
  const startedMs = new Date(task.timerStartedAt).getTime();
  if (isNaN(startedMs)) return base;
  return base + Math.max(0, Math.floor((nowMs - startedMs) / 1000));
}

export function startStudyTaskTimer(id: string): StudyTask | null {
  const tasks = getStudyTasks();
  const t = tasks.find(x => x.id === id);
  if (!t) return null;

  if (!t.timerStartedAt) {
    t.timerStartedAt = new Date().toISOString();
    t.isCompleted = false;
    t.completedAt = undefined;
    setLocal(STORAGE_KEYS.TASKS, tasks);
  }
  return t;
}

export function pauseStudyTaskTimer(id: string): StudyTask | null {
  const tasks = getStudyTasks();
  const t = tasks.find(x => x.id === id);
  if (!t) return null;

  if (t.timerStartedAt) {
    t.elapsedSeconds = getStudyTaskElapsedSeconds(t);
    t.timerStartedAt = undefined;
    t.targetDurationMinutes = Math.round(t.elapsedSeconds / 60);
    setLocal(STORAGE_KEYS.TASKS, tasks);
  }
  return t;
}

export function stopAndFinishStudyTask(id: string): StudyTask | null {
  const tasks = getStudyTasks();
  const t = tasks.find(x => x.id === id);
  if (!t) return null;

  const previousElapsed = t.elapsedSeconds || 0;
  const totalElapsed = getStudyTaskElapsedSeconds(t);
  const deltaSeconds = Math.max(0, totalElapsed - previousElapsed);

  t.elapsedSeconds = totalElapsed;
  t.timerStartedAt = undefined;
  t.targetDurationMinutes = Math.round(totalElapsed / 60);
  t.isCompleted = true;
  t.completedAt = new Date().toISOString();
  setLocal(STORAGE_KEYS.TASKS, tasks);

  if (deltaSeconds > 0) {
    incrementTodayGoal('completedHours', deltaSeconds / 3600);
  }
  return t;
}

export function toggleStudyTask(id: string): void {
  const tasks = getStudyTasks();
  const t = tasks.find(x => x.id === id);
  if (t) {
    if (!t.isCompleted && t.timerStartedAt) {
      t.elapsedSeconds = getStudyTaskElapsedSeconds(t);
      t.timerStartedAt = undefined;
      t.targetDurationMinutes = Math.round(t.elapsedSeconds / 60);
    }
    t.isCompleted = !t.isCompleted;
    t.completedAt = t.isCompleted ? new Date().toISOString() : undefined;
    setLocal(STORAGE_KEYS.TASKS, tasks);
  }
}

export function deleteStudyTask(id: string): void {
  const tasks = getStudyTasks().filter(x => x.id !== id);
  setLocal(STORAGE_KEYS.TASKS, tasks);
}

// Notes & Formula Book
export function getNotes(): NoteItem[] {
  return getLocal<NoteItem[]>(STORAGE_KEYS.NOTES, []);
}

export function saveNote(note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>, id?: string): NoteItem {
  const notes = getNotes();
  const now = new Date().toISOString();

  if (id) {
    const idx = notes.findIndex(n => n.id === id);
    if (idx !== -1) {
      notes[idx] = { ...notes[idx], ...note, updatedAt: now };
      setLocal(STORAGE_KEYS.NOTES, notes);
      return notes[idx];
    }
  }

  const newNote: NoteItem = {
    ...note,
    id: `note-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    createdAt: now,
    updatedAt: now
  };
  notes.unshift(newNote);
  setLocal(STORAGE_KEYS.NOTES, notes);
  return newNote;
}

export function deleteNote(id: string): void {
  const notes = getNotes().filter(n => n.id !== id);
  setLocal(STORAGE_KEYS.NOTES, notes);
}

// Mock Tests
export function getMockTests(): MockTestRecord[] {
  return getLocal<MockTestRecord[]>(STORAGE_KEYS.MOCK_TESTS, []);
}

export function addMockTest(record: Omit<MockTestRecord, 'id' | 'createdAt'>): MockTestRecord {
  const tests = getMockTests();
  const newTest: MockTestRecord = {
    ...record,
    id: `mock-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    createdAt: new Date().toISOString()
  };
  tests.unshift(newTest);
  setLocal(STORAGE_KEYS.MOCK_TESTS, tests);

  incrementTodayGoal('completedHours', (record.timeTakenMinutes || 60) / 60);
  return newTest;
}

export function deleteMockTest(id: string): void {
  const tests = getMockTests().filter(t => t.id !== id);
  setLocal(STORAGE_KEYS.MOCK_TESTS, tests);
}

// Daily Goals
export function getTodayGoal(dateStr?: string): DailyGoal {
  const today = dateStr || new Date().toISOString().split('T')[0];
  const all = getLocal<Record<string, DailyGoal>>(STORAGE_KEYS.DAILY_GOALS, {});
  const profile = getLocal<UserProfile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE);

  if (!all[today]) {
    all[today] = {
      goalDate: today,
      targetHours: profile.dailyStudyHoursTarget || 6,
      targetVideos: profile.dailyVideosTarget || 3,
      targetQuestions: profile.dailyQuestionsTarget || 50,
      targetRevisions: 2,
      targetVocab: 10,
      completedHours: 0,
      completedVideos: 0,
      completedQuestions: 0,
      completedRevisions: 0,
      completedVocab: 0
    };
    setLocal(STORAGE_KEYS.DAILY_GOALS, all);
  }

  return all[today];
}

// ============================================================================
// Daily Routine (Date-wise recurring & single-day checklist with % tracking)
// ============================================================================

export function getDailyRoutineStore(): DailyRoutineStore {
  const saved = getLocal<DailyRoutineStore | null>(STORAGE_KEYS.DAILY_ROUTINE, null);
  if (saved && saved.initialized) {
    return {
      initialized: true,
      tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
      completions: Array.isArray(saved.completions) ? saved.completions : [],
      skips: Array.isArray(saved.skips) ? saved.skips : []
    };
  }

  const today = getLocalTodayYmd();
  const starterStart = addDays(today, -30);
  const initialStore: DailyRoutineStore = {
    initialized: true,
    tasks: buildStarterRoutineTasks(starterStart),
    completions: [],
    skips: []
  };
  setLocal(STORAGE_KEYS.DAILY_ROUTINE, initialStore);
  return initialStore;
}

function saveDailyRoutineStore(store: DailyRoutineStore): DailyRoutineStore {
  setLocal(STORAGE_KEYS.DAILY_ROUTINE, store);
  return store;
}

export function getRoutineSummaryForDate(date: string): {
  tasks: DailyRoutineTask[];
  completions: DailyRoutineCompletion[];
  completedCount: number;
  totalCount: number;
  percentage: number;
  totalMinutes: number;
  completedMinutes: number;
} {
  const store = getDailyRoutineStore();
  const tasks = scheduleForDate(store.tasks, date, store.skips);
  const dayCompletions = store.completions.filter(c => c.date === date);
  const completedTaskIds = new Set(dayCompletions.map(c => c.taskId));

  let totalMinutes = 0;
  let completedMinutes = 0;
  let completedCount = 0;

  tasks.forEach(task => {
    const dur = Math.max(0, toMinutes(task.endTime) - toMinutes(task.startTime));
    totalMinutes += dur;
    if (completedTaskIds.has(task.id)) {
      completedCount += 1;
      completedMinutes += dur;
    }
  });

  const totalCount = tasks.length;
  const percentage = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    tasks,
    completions: dayCompletions,
    completedCount,
    totalCount,
    percentage,
    totalMinutes,
    completedMinutes
  };
}

export function toggleRoutineTaskCompletion(
  taskId: string,
  date: string
): { isCompleted: boolean; percentage: number } {
  const store = getDailyRoutineStore();
  const existingIdx = store.completions.findIndex(c => c.taskId === taskId && c.date === date);

  let isCompleted = false;
  if (existingIdx !== -1) {
    store.completions.splice(existingIdx, 1);
  } else {
    store.completions.push({
      taskId,
      date,
      completedAt: new Date().toISOString()
    });
    isCompleted = true;
  }

  saveDailyRoutineStore(store);
  const summary = getRoutineSummaryForDate(date);
  return { isCompleted, percentage: summary.percentage };
}

export type RoutineTaskInput = Omit<DailyRoutineTask, 'id' | 'createdAt' | 'isActive' | 'endDate'> & {
  endDate?: string | null;
};

export function addRoutineTask(input: RoutineTaskInput): DailyRoutineTask {
  const store = getDailyRoutineStore();
  const newTask: DailyRoutineTask = {
    ...input,
    id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    endDate: input.endDate ?? null,
    isActive: true,
    createdAt: new Date().toISOString()
  };
  store.tasks.push(newTask);
  saveDailyRoutineStore(store);
  return newTask;
}

export function saveRoutineTaskEdit(
  taskId: string,
  date: string,
  patch: Omit<RoutineTaskInput, 'startDate' | 'endDate'>,
  scope: 'one' | 'future'
): void {
  const store = getDailyRoutineStore();
  const idx = store.tasks.findIndex(t => t.id === taskId);
  if (idx === -1) return;

  const existing = store.tasks[idx];
  if (existing.recurrenceType === 'none') {
    store.tasks[idx] = { ...existing, ...patch };
    saveDailyRoutineStore(store);
    return;
  }

  if (scope === 'one') {
    if (!store.skips.some(s => s.taskId === taskId && s.date === date)) {
      store.skips.push({ taskId, date });
    }
    store.tasks.push({
      ...patch,
      id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recurrenceType: 'none',
      recurrenceDays: [],
      startDate: date,
      endDate: null,
      isActive: true,
      createdAt: new Date().toISOString()
    });
    saveDailyRoutineStore(store);
    return;
  }

  if (date <= existing.startDate) {
    store.tasks[idx] = { ...existing, ...patch };
  } else {
    store.tasks[idx] = { ...existing, endDate: addDays(date, -1) };
    store.tasks.push({
      ...patch,
      id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      startDate: date,
      endDate: existing.endDate,
      isActive: true,
      createdAt: new Date().toISOString()
    });
  }
  saveDailyRoutineStore(store);
}

export function deleteRoutineTaskScoped(
  taskId: string,
  date: string,
  scope: 'one' | 'future'
): void {
  const store = getDailyRoutineStore();
  const idx = store.tasks.findIndex(t => t.id === taskId);
  if (idx === -1) return;

  const existing = store.tasks[idx];
  if (existing.recurrenceType === 'none' || (scope === 'future' && date <= existing.startDate)) {
    store.tasks.splice(idx, 1);
    store.skips = store.skips.filter(s => s.taskId !== taskId);
    store.completions = store.completions.filter(c => c.taskId !== taskId);
  } else if (scope === 'one') {
    if (!store.skips.some(s => s.taskId === taskId && s.date === date)) {
      store.skips.push({ taskId, date });
    }
    store.completions = store.completions.filter(c => !(c.taskId === taskId && c.date === date));
  } else {
    store.tasks[idx] = { ...existing, endDate: addDays(date, -1) };
    store.completions = store.completions.filter(c => !(c.taskId === taskId && c.date >= date));
  }

  saveDailyRoutineStore(store);
}

export function duplicateRoutineTask(taskId: string, date: string): DailyRoutineTask | null {
  const store = getDailyRoutineStore();
  const task = store.tasks.find(t => t.id === taskId);
  if (!task) return null;

  const dur = Math.max(15, toMinutes(task.endTime) - toMinutes(task.startTime));
  const startMins = Math.min(toMinutes(task.endTime), 23 * 60 + 44);
  const endMins = Math.min(startMins + dur, 23 * 60 + 59);
  const fmt = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

  return addRoutineTask({
    title: `${task.title} (Copy)`,
    description: task.description,
    category: task.category,
    color: task.color,
    startTime: fmt(startMins),
    endTime: fmt(endMins),
    recurrenceType: 'none',
    recurrenceDays: [],
    startDate: date
  });
}

export function resetStarterRoutine(): DailyRoutineStore {
  const today = getLocalTodayYmd();
  const store = getDailyRoutineStore();
  const starterStart = addDays(today, -30);
  const starterIds = new Set(buildStarterRoutineTasks(starterStart).map(t => t.id));
  const customTasks = store.tasks.filter(t => !starterIds.has(t.id));
  const nextStore: DailyRoutineStore = {
    initialized: true,
    tasks: [...buildStarterRoutineTasks(starterStart), ...customTasks],
    completions: store.completions,
    skips: store.skips.filter(s => !starterIds.has(s.taskId))
  };
  return saveDailyRoutineStore(nextStore);
}

export function updateTodayGoal(updates: Partial<DailyGoal>, dateStr?: string): DailyGoal {
  const today = dateStr || new Date().toISOString().split('T')[0];
  const all = getLocal<Record<string, DailyGoal>>(STORAGE_KEYS.DAILY_GOALS, {});
  const current = getTodayGoal(today);

  all[today] = { ...current, ...updates };
  setLocal(STORAGE_KEYS.DAILY_GOALS, all);
  return all[today];
}

function incrementTodayGoal(field: keyof DailyGoal, amount: number) {
  const goal = getTodayGoal();
  const currentVal = (goal[field] as number) || 0;
  updateTodayGoal({ [field]: Number((currentVal + amount).toFixed(2)) });
}

// Profile & Settings
export function getUserProfile(): UserProfile {
  return getLocal<UserProfile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE);
}

export function saveUserProfile(profile: Partial<UserProfile>): UserProfile {
  const current = getUserProfile();
  const updated = { ...current, ...profile };
  setLocal(STORAGE_KEYS.PROFILE, updated);
  return updated;
}

export function getAppSettings(): AppSettings {
  return getLocal<AppSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
}

export function saveAppSettings(settings: Partial<AppSettings>): AppSettings {
  const current = getAppSettings();
  const updated = { ...current, ...settings };
  setLocal(STORAGE_KEYS.SETTINGS, updated);

  // Apply dark mode class to html document
  if (updated.theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else if (updated.theme === 'light') {
    document.documentElement.classList.remove('dark');
  } else {
    // system
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  return updated;
}

