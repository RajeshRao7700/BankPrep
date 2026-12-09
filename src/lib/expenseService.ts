import { supabase, isSupabaseConfigured } from './supabase';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  ExpenseRecord,
  MonthlyBudgetRecord
} from './types';
import { triggerCloudSync } from './storage';

export const DEFAULT_MY_CONTRIBUTION = 40000;
export const DEFAULT_BROTHER_CONTRIBUTION = 40000;
export const QUICK_EXPENSE_AMOUNTS = [100, 200, 500, 1000] as const;

export const EXPENSE_SETUP_SQL = `-- ============================================================================
-- BankPrep - Family Expense Tracker Database Setup
-- Run once in Supabase SQL Editor to create monthly_budgets & expenses tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.monthly_budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    month TEXT NOT NULL CHECK (month ~ '^\\d{4}-\\d{2}$'),
    my_contribution NUMERIC(12,2) NOT NULL DEFAULT 40000.00 CHECK (my_contribution >= 0),
    brother_contribution NUMERIC(12,2) NOT NULL DEFAULT 40000.00 CHECK (brother_contribution >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uk_monthly_budgets_user_month UNIQUE (user_id, month)
);

CREATE TABLE IF NOT EXISTS public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    expense_date DATE NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    my_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (my_amount >= 0),
    brother_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (brother_amount >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_expenses_positive_total CHECK (my_amount + brother_amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_monthly_budgets_user_month ON public.monthly_budgets (user_id, month);
CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON public.expenses (user_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_user_category ON public.expenses (user_id, category);

ALTER TABLE public.monthly_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own monthly_budgets" ON public.monthly_budgets;
CREATE POLICY "Users manage own monthly_budgets" ON public.monthly_budgets FOR ALL
USING (auth.uid() IS NULL OR auth.uid()::text = user_id)
WITH CHECK (auth.uid() IS NULL OR auth.uid()::text = user_id);

DROP POLICY IF EXISTS "Users manage own expenses" ON public.expenses;
CREATE POLICY "Users manage own expenses" ON public.expenses FOR ALL
USING (auth.uid() IS NULL OR auth.uid()::text = user_id)
WITH CHECK (auth.uid() IS NULL OR auth.uid()::text = user_id);

GRANT ALL ON TABLE public.monthly_budgets TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.expenses TO anon, authenticated, service_role;
`;

export const EXPENSE_LOCAL_KEYS = {
  BUDGETS: 'bankprep_expense_budgets',
  EXPENSES: 'bankprep_expenses',
  CUSTOM_CATEGORIES: 'bankprep_expense_categories'
};

export function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalCurrentMonth(): string {
  return getLocalTodayYmd().slice(0, 7);
}

export function getMonthDateBounds(month: string): { start: string; end: string } {
  const [yStr, mStr] = month.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const mon = Number(mStr) || 1;
  const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return {
    start: `${year}-${String(mon).padStart(2, '0')}-01`,
    end: `${year}-${String(mon).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  };
}

export function shiftMonth(month: string, delta: number): string {
  const [yStr, mStr] = month.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const mon = (Number(mStr) || 1) - 1;
  const d = new Date(Date.UTC(year, mon + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(month: string): string {
  const [yStr, mStr] = month.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const mon = (Number(mStr) || 1) - 1;
  return new Date(Date.UTC(year, mon, 1)).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric'
  });
}

export function formatExpenseDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isWhole = Math.abs(safe - Math.round(safe)) < 0.005;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2
  }).format(safe);
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getLocalList<T>(key: string, userId: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${key}_${userId}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function setLocalList<T>(key: string, userId: string, val: T): void {
  try {
    localStorage.setItem(`${key}_${userId}`, JSON.stringify(val));
    if (userId && userId !== 'usr_logged_out' && userId !== 'usr_default') {
      triggerCloudSync();
    }
  } catch (e) {
    console.error('Failed saving expense local cache', e);
  }
}

export function getCustomExpenseCategories(userId: string): string[] {
  const custom = getLocalList<string[]>(EXPENSE_LOCAL_KEYS.CUSTOM_CATEGORIES, userId, []);
  const combined = [...DEFAULT_EXPENSE_CATEGORIES, ...custom.filter(c => c && !DEFAULT_EXPENSE_CATEGORIES.includes(c as any))];
  return combined;
}

export function addCustomExpenseCategory(userId: string, categoryName: string): string[] {
  const trimmed = categoryName.trim();
  if (!trimmed) return getCustomExpenseCategories(userId);
  const existing = getLocalList<string[]>(EXPENSE_LOCAL_KEYS.CUSTOM_CATEGORIES, userId, []);
  const alreadyExists = [...DEFAULT_EXPENSE_CATEGORIES, ...existing].some(
    c => c.toLowerCase() === trimmed.toLowerCase()
  );
  if (!alreadyExists) {
    const next = [...existing, trimmed];
    setLocalList(EXPENSE_LOCAL_KEYS.CUSTOM_CATEGORIES, userId, next);
  }
  return getCustomExpenseCategories(userId);
}

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    Boolean(err.message && err.message.toLowerCase().includes('could not find the table'))
  );
}

function mapBudgetRow(row: any): MonthlyBudgetRecord {
  return {
    id: row.id,
    userId: row.user_id,
    month: row.month,
    myContribution: Number(row.my_contribution) || 0,
    brotherContribution: Number(row.brother_contribution) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapExpenseRow(row: any): ExpenseRecord {
  return {
    id: row.id,
    userId: row.user_id,
    expenseDate: typeof row.expense_date === 'string' ? row.expense_date.slice(0, 10) : String(row.expense_date),
    category: row.category,
    description: row.description || '',
    myAmount: Number(row.my_amount) || 0,
    brotherAmount: Number(row.brother_amount) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export interface MonthExpenseBundle {
  budget: MonthlyBudgetRecord;
  monthExpenses: ExpenseRecord[];
  todayExpensesTotal: number;
  supabaseTablesReady: boolean;
  source: 'supabase' | 'local';
  warning?: string;
}

/**
 * Loads selected month's budget, month's expenses, and today's total expenses.
 * Prefers dedicated Supabase tables (`monthly_budgets` & `expenses`) and gracefully
 * falls back to user-scoped local cache if tables haven't been created yet or offline.
 */
export async function loadMonthExpenseBundle(
  userId: string,
  month: string
): Promise<MonthExpenseBundle> {
  const { start, end } = getMonthDateBounds(month);
  const todayStr = getLocalTodayYmd();

  const localBudgets = getLocalList<Record<string, MonthlyBudgetRecord>>(EXPENSE_LOCAL_KEYS.BUDGETS, userId, {});
  const localExpenses = getLocalList<ExpenseRecord[]>(EXPENSE_LOCAL_KEYS.EXPENSES, userId, []);

  const defaultBudget: MonthlyBudgetRecord = localBudgets[month] || {
    id: `local-budget-${month}`,
    userId,
    month,
    myContribution: DEFAULT_MY_CONTRIBUTION,
    brotherContribution: DEFAULT_BROTHER_CONTRIBUTION
  };

  if (!isSupabaseConfigured()) {
    const filteredMonth = localExpenses
      .filter(e => e.expenseDate >= start && e.expenseDate <= end)
      .sort((a, b) => (b.expenseDate.localeCompare(a.expenseDate)) || (b.createdAt || '').localeCompare(a.createdAt || ''));
    const todayTotal = localExpenses
      .filter(e => e.expenseDate === todayStr)
      .reduce((sum, e) => sum + e.myAmount + e.brotherAmount, 0);

    return {
      budget: defaultBudget,
      monthExpenses: filteredMonth,
      todayExpensesTotal: todayTotal,
      supabaseTablesReady: false,
      source: 'local'
    };
  }

  try {
    const [budgetRes, monthExpRes, todayExpRes] = await Promise.all([
      supabase
        .from('monthly_budgets')
        .select('*')
        .eq('user_id', userId)
        .eq('month', month)
        .maybeSingle(),
      supabase
        .from('expenses')
        .select('*')
        .eq('user_id', userId)
        .gte('expense_date', start)
        .lte('expense_date', end)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('expenses')
        .select('my_amount, brother_amount')
        .eq('user_id', userId)
        .eq('expense_date', todayStr)
    ]);

    if (isMissingTableError(budgetRes.error) || isMissingTableError(monthExpRes.error)) {
      const filteredMonth = localExpenses
        .filter(e => e.expenseDate >= start && e.expenseDate <= end)
        .sort((a, b) => (b.expenseDate.localeCompare(a.expenseDate)) || (b.createdAt || '').localeCompare(a.createdAt || ''));
      const todayTotal = localExpenses
        .filter(e => e.expenseDate === todayStr)
        .reduce((sum, e) => sum + e.myAmount + e.brotherAmount, 0);

      return {
        budget: defaultBudget,
        monthExpenses: filteredMonth,
        todayExpensesTotal: todayTotal,
        supabaseTablesReady: false,
        source: 'local',
        warning: 'Supabase tables monthly_budgets / expenses are not created yet. Showing synced local cache until SQL setup is run.'
      };
    }

    if (budgetRes.error) throw new Error(budgetRes.error.message);
    if (monthExpRes.error) throw new Error(monthExpRes.error.message);
    if (todayExpRes.error) throw new Error(todayExpRes.error.message);

    const budget = budgetRes.data ? mapBudgetRow(budgetRes.data) : defaultBudget;
    const monthExpenses = (monthExpRes.data || []).map(mapExpenseRow);
    const todayExpensesTotal = (todayExpRes.data || []).reduce(
      (sum: number, row: any) => sum + (Number(row.my_amount) || 0) + (Number(row.brother_amount) || 0),
      0
    );

    // Refresh local cache with latest Supabase records for this month
    if (budgetRes.data) {
      localBudgets[month] = budget;
      setLocalList(EXPENSE_LOCAL_KEYS.BUDGETS, userId, localBudgets);
    }

    const otherMonths = localExpenses.filter(e => e.expenseDate < start || e.expenseDate > end);
    const mergedExpenses = [...monthExpenses, ...otherMonths];
    setLocalList(EXPENSE_LOCAL_KEYS.EXPENSES, userId, mergedExpenses);

    return {
      budget,
      monthExpenses,
      todayExpensesTotal,
      supabaseTablesReady: true,
      source: 'supabase'
    };
  } catch (err: any) {
    const filteredMonth = localExpenses
      .filter(e => e.expenseDate >= start && e.expenseDate <= end)
      .sort((a, b) => (b.expenseDate.localeCompare(a.expenseDate)) || (b.createdAt || '').localeCompare(a.createdAt || ''));
    const todayTotal = localExpenses
      .filter(e => e.expenseDate === todayStr)
      .reduce((sum, e) => sum + e.myAmount + e.brotherAmount, 0);

    return {
      budget: defaultBudget,
      monthExpenses: filteredMonth,
      todayExpensesTotal: todayTotal,
      supabaseTablesReady: false,
      source: 'local',
      warning: err?.message || 'Unable to reach Supabase right now. Showing cached data.'
    };
  }
}

export async function saveMonthlyBudgetRecord(
  userId: string,
  month: string,
  myContribution: number,
  brotherContribution: number
): Promise<{ budget: MonthlyBudgetRecord; savedToSupabase: boolean; error?: string }> {
  const cleanMy = Math.max(0, Number(myContribution) || 0);
  const cleanBro = Math.max(0, Number(brotherContribution) || 0);
  const now = new Date().toISOString();

  const localBudgets = getLocalList<Record<string, MonthlyBudgetRecord>>(EXPENSE_LOCAL_KEYS.BUDGETS, userId, {});
  const existing = localBudgets[month];

  const optimistic: MonthlyBudgetRecord = {
    id: existing?.id && !existing.id.startsWith('local-') ? existing.id : generateUuid(),
    userId,
    month,
    myContribution: cleanMy,
    brotherContribution: cleanBro,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };

  localBudgets[month] = optimistic;
  setLocalList(EXPENSE_LOCAL_KEYS.BUDGETS, userId, localBudgets);

  if (!isSupabaseConfigured()) {
    return { budget: optimistic, savedToSupabase: false };
  }

  try {
    const { data, error } = await supabase
      .from('monthly_budgets')
      .upsert(
        {
          user_id: userId,
          month,
          my_contribution: cleanMy,
          brother_contribution: cleanBro,
          updated_at: now
        },
        { onConflict: 'user_id,month' }
      )
      .select()
      .single();

    if (error) {
      return {
        budget: optimistic,
        savedToSupabase: false,
        error: isMissingTableError(error)
          ? 'Saved locally. Run the Expense Tracker SQL in Supabase to persist to monthly_budgets.'
          : error.message
      };
    }

    const mapped = mapBudgetRow(data);
    localBudgets[month] = mapped;
    setLocalList(EXPENSE_LOCAL_KEYS.BUDGETS, userId, localBudgets);
    return { budget: mapped, savedToSupabase: true };
  } catch (e: any) {
    return { budget: optimistic, savedToSupabase: false, error: e?.message };
  }
}

export interface ExpenseInput {
  id?: string; // optional client idempotency key
  expenseDate: string;
  category: string;
  description?: string;
  myAmount: number;
  brotherAmount: number;
}

export async function createExpenseRecord(
  userId: string,
  input: ExpenseInput
): Promise<{ expense: ExpenseRecord; savedToSupabase: boolean; error?: string }> {
  const now = new Date().toISOString();
  const id = input.id || generateUuid();
  const cleanMy = Math.max(0, Number(input.myAmount) || 0);
  const cleanBro = Math.max(0, Number(input.brotherAmount) || 0);

  const localExpenses = getLocalList<ExpenseRecord[]>(EXPENSE_LOCAL_KEYS.EXPENSES, userId, []);
  const record: ExpenseRecord = {
    id,
    userId,
    expenseDate: input.expenseDate,
    category: input.category.trim(),
    description: input.description?.trim() || '',
    myAmount: cleanMy,
    brotherAmount: cleanBro,
    createdAt: now,
    updatedAt: now
  };

  // Prevent duplicate id entries locally
  const nextLocal = [record, ...localExpenses.filter(e => e.id !== id)];
  setLocalList(EXPENSE_LOCAL_KEYS.EXPENSES, userId, nextLocal);

  if (!isSupabaseConfigured()) {
    return { expense: record, savedToSupabase: false };
  }

  try {
    const { data, error } = await supabase
      .from('expenses')
      .upsert(
        {
          id,
          user_id: userId,
          expense_date: record.expenseDate,
          category: record.category,
          description: record.description || null,
          my_amount: cleanMy,
          brother_amount: cleanBro,
          updated_at: now
        },
        { onConflict: 'id' }
      )
      .select()
      .single();

    if (error) {
      return {
        expense: record,
        savedToSupabase: false,
        error: isMissingTableError(error)
          ? 'Saved locally. Run the Expense Tracker SQL in Supabase to sync to the expenses table.'
          : error.message
      };
    }

    const mapped = mapExpenseRow(data);
    const updatedLocal = [mapped, ...localExpenses.filter(e => e.id !== mapped.id)];
    setLocalList(EXPENSE_LOCAL_KEYS.EXPENSES, userId, updatedLocal);
    return { expense: mapped, savedToSupabase: true };
  } catch (e: any) {
    return { expense: record, savedToSupabase: false, error: e?.message };
  }
}

export async function updateExpenseRecord(
  userId: string,
  expenseId: string,
  input: ExpenseInput
): Promise<{ expense: ExpenseRecord; savedToSupabase: boolean; error?: string }> {
  const now = new Date().toISOString();
  const cleanMy = Math.max(0, Number(input.myAmount) || 0);
  const cleanBro = Math.max(0, Number(input.brotherAmount) || 0);

  const localExpenses = getLocalList<ExpenseRecord[]>(EXPENSE_LOCAL_KEYS.EXPENSES, userId, []);
  const existing = localExpenses.find(e => e.id === expenseId);

  const updated: ExpenseRecord = {
    id: expenseId,
    userId,
    expenseDate: input.expenseDate,
    category: input.category.trim(),
    description: input.description?.trim() || '',
    myAmount: cleanMy,
    brotherAmount: cleanBro,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };

  setLocalList(
    EXPENSE_LOCAL_KEYS.EXPENSES,
    userId,
    localExpenses.map(e => (e.id === expenseId ? updated : e))
  );

  if (!isSupabaseConfigured()) {
    return { expense: updated, savedToSupabase: false };
  }

  try {
    const { data, error } = await supabase
      .from('expenses')
      .update({
        expense_date: updated.expenseDate,
        category: updated.category,
        description: updated.description || null,
        my_amount: cleanMy,
        brother_amount: cleanBro,
        updated_at: now
      })
      .eq('id', expenseId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      return {
        expense: updated,
        savedToSupabase: false,
        error: isMissingTableError(error) ? undefined : error.message
      };
    }

    const mapped = mapExpenseRow(data);
    setLocalList(
      EXPENSE_LOCAL_KEYS.EXPENSES,
      userId,
      localExpenses.map(e => (e.id === expenseId ? mapped : e))
    );
    return { expense: mapped, savedToSupabase: true };
  } catch (e: any) {
    return { expense: updated, savedToSupabase: false, error: e?.message };
  }
}

export async function deleteExpenseRecord(
  userId: string,
  expenseId: string
): Promise<{ deletedFromSupabase: boolean; error?: string }> {
  const localExpenses = getLocalList<ExpenseRecord[]>(EXPENSE_LOCAL_KEYS.EXPENSES, userId, []);
  setLocalList(
    EXPENSE_LOCAL_KEYS.EXPENSES,
    userId,
    localExpenses.filter(e => e.id !== expenseId)
  );

  if (!isSupabaseConfigured()) {
    return { deletedFromSupabase: false };
  }

  try {
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('user_id', userId);

    if (error) {
      return {
        deletedFromSupabase: false,
        error: isMissingTableError(error) ? undefined : error.message
      };
    }
    return { deletedFromSupabase: true };
  } catch (e: any) {
    return { deletedFromSupabase: false, error: e?.message };
  }
}
