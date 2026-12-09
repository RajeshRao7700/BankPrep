export type SubjectCode = 'quant' | 'reasoning' | 'english';

export type TopicStatus = 'Not Started' | 'Learning' | 'Practicing' | 'Revision Required' | 'Completed';

export interface Subject {
  id: string;
  name: string;
  code: SubjectCode;
  color: string;
  bgLight: string;
  bgDark: string;
  border: string;
  icon: string;
  description: string;
}

export interface SyllabusTopic {
  id: string;
  subjectCode: SubjectCode;
  name: string;
  orderIndex: number;
  defaultTargetQuestions: number;
  defaultTotalClasses?: number;
  isCustom?: boolean;
}

export interface UserTopicState {
  topicId: string;
  status: TopicStatus;
  confidenceLevel: number; // 1 to 5
  targetQuestions: number;
  learningStartDate?: string;
  completedDate?: string;
  weakConcepts?: string;
  mistakesToAvoid?: string;
  personalNotes?: string;
  timeSpentMinutes: number;
  updatedAt: string;
}

export interface TopicCourseConfig {
  topicId: string;
  totalClasses: number;
  courseName?: string;
  externalCourseUrl?: string;
  notes?: string;
  updatedAt: string;
}

export interface VideoClassItem {
  id: string;
  topicId: string;
  classNumber: number;
  title: string;
  isCompleted: boolean;
  completedAt?: string;
  notes?: string;
  externalVideoUrl?: string;
}

export interface PracticeRecord {
  id: string;
  topicId: string;
  practiceDate: string;
  attemptedQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  skippedQuestions: number;
  timeSpentMinutes: number;
  difficultyLevel: 'Beginner' | 'Intermediate' | 'Advanced';
  source: 'Book' | 'Website' | 'Mock' | 'Other';
  notes?: string;
  createdAt: string;
}

export interface RevisionRecord {
  id: string;
  topicId: string;
  revisionNumber: number; // 1, 2, 3, 4, 5
  scheduledDate: string;
  completedDate?: string;
  isCompleted: boolean;
  durationMinutes: number;
  questionsSolved: number;
  confidenceLevel: number; // 1 to 5
  notes?: string;
  createdAt: string;
}

export type TaskType = 'Watch Video' | 'Practice Questions' | 'Revision' | 'Mock Test' | 'Vocabulary' | 'Formula Revision';

export interface StudyTask {
  id: string;
  taskDate: string;
  subjectCode: SubjectCode;
  topicId?: string;
  taskType: TaskType;
  title: string;
  targetDurationMinutes?: number;
  elapsedSeconds?: number;
  timerStartedAt?: string;
  priority: 'High' | 'Medium' | 'Low';
  isCompleted: boolean;
  completedAt?: string;
  notes?: string;
  createdAt: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: 'Quantitative formulas' | 'Reasoning shortcuts' | 'English grammar' | 'Vocabulary' | 'Important questions' | 'Mistakes' | 'General preparation notes';
  subjectCode?: SubjectCode;
  topicId?: string;
  tags: string[];
  isFavourite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MockTestRecord {
  id: string;
  testName: string;
  provider: string; // e.g. Testbook, Oliveboard, PracticeMock, Guidely, Adda247
  testDate: string;
  testType: 'Full Length' | 'Sectional';
  totalMarks: number;
  marksObtained: number;
  totalQuestions: number;
  attemptedQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  skippedQuestions: number;
  timeTakenMinutes: number;
  quantScore: number;
  reasoningScore: number;
  englishScore: number;
  notes?: string;
  createdAt: string;
}

export interface DailyGoal {
  goalDate: string;
  targetHours: number;
  targetVideos: number;
  targetQuestions: number;
  targetRevisions: number;
  targetVocab: number;
  completedHours: number;
  completedVideos: number;
  completedQuestions: number;
  completedRevisions: number;
  completedVocab: number;
}

export interface UserProfile {
  id: string;
  email?: string;
  phone?: string;
  fullName: string;
  targetExam: string;
  targetYear: number;
  preparationStartDate: string;
  examDate?: string;
  durationDays: number;
  dailyStudyHoursTarget: number;
  dailyQuestionsTarget: number;
  dailyVideosTarget: number;
}

export interface RegisteredAccount {
  id: string;
  identifier: string; // phone or email (normalized)
  phone?: string;
  email?: string;
  passwordHash: string;
  fullName: string;
  createdAt: string;
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  weeklyStructure: {
    [day: string]: string; // Monday to Sunday custom descriptions
  };
}

export type RoutineRecurrenceType = 'daily' | 'weekdays' | 'weekends' | 'custom' | 'none';

export type RoutineCategory = 'quant' | 'reasoning' | 'english' | 'ca' | 'revision' | 'general';

export interface DailyRoutineTask {
  id: string;
  title: string;
  description?: string;
  category: RoutineCategory;
  color: string;
  startTime: string; // HH:MM (24h)
  endTime: string;   // HH:MM (24h)
  recurrenceType: RoutineRecurrenceType;
  recurrenceDays: number[]; // 0=Sun..6=Sat for custom recurrence
  startDate: string; // YYYY-MM-DD
  endDate: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface DailyRoutineCompletion {
  taskId: string;
  date: string; // YYYY-MM-DD
  completedAt: string; // ISO timestamp
}

export interface DailyRoutineSkip {
  taskId: string;
  date: string; // YYYY-MM-DD
}

export interface DailyRoutineStore {
  initialized: boolean;
  tasks: DailyRoutineTask[];
  completions: DailyRoutineCompletion[];
  skips: DailyRoutineSkip[];
}

export const DEFAULT_EXPENSE_CATEGORIES = [
  'PG Rent',
  'Groceries',
  'Food & Dining',
  'Electricity',
  'Internet / WiFi',
  'Travel',
  'EMI',
  'Shopping',
  'Household Items',
  'Daily',
  'BC1',
  'BC2',
  'Other'
] as const;

export type DefaultExpenseCategory = (typeof DEFAULT_EXPENSE_CATEGORIES)[number];

export interface MonthlyBudgetRecord {
  id: string;
  userId: string;
  month: string; // YYYY-MM
  myContribution: number;
  brotherContribution: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExpenseRecord {
  id: string;
  userId: string;
  expenseDate: string; // YYYY-MM-DD
  category: string;
  description?: string;
  myAmount: number;
  brotherAmount: number;
  createdAt?: string;
  updatedAt?: string;
}

