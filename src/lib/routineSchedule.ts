import { DailyRoutineSkip, DailyRoutineTask, RoutineCategory, RoutineRecurrenceType } from './types';

export const ROUTINE_CATEGORIES: Array<{ value: RoutineCategory; label: string; badgeClass: string }> = [
  { value: 'quant', label: 'Maths / Quant', badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' },
  { value: 'reasoning', label: 'Reasoning', badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' },
  { value: 'english', label: 'English & Vocab', badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
  { value: 'general', label: 'EveryDay Task', badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' }
];

export const ROUTINE_COLORS: string[] = [
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#8b5cf6', // Purple
  '#f43f5e', // Rose
  '#06b6d4', // Cyan
  '#ec4899', // Pink
  '#64748b', // Slate
];

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseYmd(s: string): [number, number, number] {
  const [y = 1970, m = 1, d = 1] = s.split('-').map(Number);
  return [y, m, d];
}

export function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalNowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function dayOfWeek(date: string): number {
  const [y, m, d] = parseYmd(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = parseYmd(date);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function toMinutes(t: string): number {
  const [h = 0, m = 0] = t.split(':').map(Number);
  return h * 60 + m;
}

export function fmtTime(t: string): string {
  const mins = toMinutes(t);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const ap = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
}

export function fmtDuration(mins: number): string {
  if (mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

export function prettyDate(date: string): string {
  const [y, m, d] = parseYmd(date);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
}

export function shortDateLabel(date: string): { dow: string; dayNum: string; month: string } {
  const [y, m, d] = parseYmd(date);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    dow: DAY_SHORT[dt.getUTCDay()],
    dayNum: String(d),
    month: dt.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short' })
  };
}

export function occursOn(task: DailyRoutineTask, date: string, skips: DailyRoutineSkip[] = []): boolean {
  if (!task.isActive) return false;
  if (date < task.startDate) return false;
  if (task.endDate && date > task.endDate) return false;
  if (skips.some(s => s.taskId === task.id && s.date === date)) return false;

  const dow = dayOfWeek(date);
  switch (task.recurrenceType) {
    case 'none':
      return date === task.startDate;
    case 'daily':
      return true;
    case 'weekdays':
      return dow >= 1 && dow <= 5;
    case 'weekends':
      return dow === 0 || dow === 6;
    case 'custom':
      return task.recurrenceDays.includes(dow);
    default:
      return false;
  }
}

export function scheduleForDate(
  tasks: DailyRoutineTask[],
  date: string,
  skips: DailyRoutineSkip[] = []
): DailyRoutineTask[] {
  return tasks
    .filter(t => occursOn(t, date, skips))
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
}

export function findOverlaps(
  dayTasks: DailyRoutineTask[],
  startTime: string,
  endTime: string,
  ignoreId?: string
): DailyRoutineTask[] {
  const s = toMinutes(startTime);
  const e = toMinutes(endTime);
  return dayTasks.filter(t => t.id !== ignoreId && toMinutes(t.startTime) < e && toMinutes(t.endTime) > s);
}

export function recurrenceLabel(type: RoutineRecurrenceType, days: number[] = []): string {
  switch (type) {
    case 'daily':
      return 'Every day';
    case 'weekdays':
      return 'Weekdays';
    case 'weekends':
      return 'Weekends';
    case 'custom':
      return days.length ? days.map(d => DAY_SHORT[d]).join(', ') : 'Custom';
    case 'none':
    default:
      return 'Only this day';
  }
}

export function buildStarterRoutineTasks(startDate: string): DailyRoutineTask[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'rt-starter-vocab',
      title: 'The Hindu Editorial & 15 Daily Vocab Words',
      description: 'Read 1 editorial article, note 15 new words with synonyms & antonyms.',
      category: 'english',
      color: '#f59e0b',
      startTime: '07:00',
      endTime: '07:45',
      recurrenceType: 'daily',
      recurrenceDays: [],
      startDate,
      endDate: null,
      isActive: true,
      createdAt: now
    },
    {
      id: 'rt-starter-quant',
      title: 'Quantitative Aptitude Class + Speed Maths Drill',
      description: 'Watch concept lecture or solve 20 Simplification, Number Series & Quadratic Qs.',
      category: 'quant',
      color: '#3b82f6',
      startTime: '09:00',
      endTime: '11:00',
      recurrenceType: 'daily',
      recurrenceDays: [],
      startDate,
      endDate: null,
      isActive: true,
      createdAt: now
    },
    {
      id: 'rt-starter-reasoning',
      title: 'Reasoning Puzzles & Seating Arrangement Practice',
      description: 'Solve 4-5 Prelims/Mains level puzzles with timer + Syllogism/Inequality.',
      category: 'reasoning',
      color: '#10b981',
      startTime: '14:00',
      endTime: '15:30',
      recurrenceType: 'daily',
      recurrenceDays: [],
      startDate,
      endDate: null,
      isActive: true,
      createdAt: now
    },
    {
      id: 'rt-starter-ca',
      title: 'Daily Current Affairs & Banking Awareness',
      description: 'Cover daily news, RBI circulars, and static banking updates.',
      category: 'ca',
      color: '#8b5cf6',
      startTime: '17:30',
      endTime: '18:30',
      recurrenceType: 'daily',
      recurrenceDays: [],
      startDate,
      endDate: null,
      isActive: true,
      createdAt: now
    },
    {
      id: 'rt-starter-revision',
      title: 'Daily Formula & Weak Concept Revision',
      description: 'Revise today’s mistakes, arithmetic formulas, and puzzle tricks before sleep.',
      category: 'revision',
      color: '#f43f5e',
      startTime: '21:00',
      endTime: '21:45',
      recurrenceType: 'daily',
      recurrenceDays: [],
      startDate,
      endDate: null,
      isActive: true,
      createdAt: now
    }
  ];
}
